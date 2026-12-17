"""Authenticated Delta Exchange India / Testnet v2 HMAC-SHA256 client & Trade History sync.

Verifies official Delta Exchange v2 signature format:
  message = method + timestamp + requestPath + queryParams + body
  headers = { 'api-key', 'timestamp', 'signature', 'Content-Type', 'User-Agent' }
Strictly read-only (GET balances, positions, orders, fills); never submits live orders or persists secrets.
"""

from __future__ import annotations

import hashlib
import hmac
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Optional

import httpx
from sqlalchemy.orm import Session

from app.config import DELTA_INDIA_REST_URL, DELTA_INDIA_TESTNET_REST_URL, get_delta_api_credentials
from app.models import ExecutionEvent, SimulatedOrder, Trace
from app.services.delta_market import log_integration_event
from app.services.investigator import investigate_trace
from app.services.patterns import compute_pattern_intelligence
from app.services.replay import get_or_create_replay
from app.services.reports import generate_report_for_trace


def generate_delta_signature(secret: str, method: str, timestamp: str, path: str, query_params: str = "", body: str = "") -> str:
    """Compute official Delta Exchange v2 HMAC-SHA256 hex signature."""
    prehash = f"{method.upper()}{timestamp}{path}{query_params}{body}"
    return hmac.new(secret.encode("utf-8"), prehash.encode("utf-8"), hashlib.sha256).hexdigest()


def _signed_get(
    base_url: str,
    api_key: str,
    api_secret: str,
    path: str,
    query_params: str = "",
) -> dict[str, Any]:
    ts = str(int(time.time()))
    sig = generate_delta_signature(api_secret, "GET", ts, path, query_params, "")
    headers = {
        "api-key": api_key,
        "timestamp": ts,
        "signature": sig,
        "Content-Type": "application/json",
        "User-Agent": "traceforge-ai/3.2",
    }
    url = f"{base_url.rstrip('/')}{path}{query_params}"
    with httpx.Client(timeout=10.0) as client:
        res = client.get(url, headers=headers)
        data = res.json() if res.content else {}
        return {
            "status_code": res.status_code,
            "ok": res.status_code == 200 and bool(data.get("success", True)),
            "data": data,
        }


def fetch_delta_authenticated_snapshot(
    db: Session,
    *,
    api_key: Optional[str] = None,
    api_secret: Optional[str] = None,
    environment: str = "india_prod",
    sync_traces: bool = False,
) -> dict[str, Any]:
    """Query signed Delta v2 wallet balances, positions, orders, and recent fills (read-only)."""
    env_key, env_secret, env_url = get_delta_api_credentials()
    used_key = (api_key or env_key).strip()
    used_secret = (api_secret or env_secret).strip()

    if environment == "india_testnet":
        base_url = DELTA_INDIA_TESTNET_REST_URL
    elif environment == "india_prod":
        base_url = DELTA_INDIA_REST_URL
    else:
        base_url = env_url

    if not used_key or not used_secret:
        return {
            "authenticated": False,
            "environment": environment,
            "base_url": base_url,
            "error": (
                "No Delta API key configured. Provide a free read-only Delta Exchange API key & secret "
                "(from AlgoHub -> APIs -> Manage API Keys) or configure DELTA_API_KEY / DELTA_API_SECRET in backend env."
            ),
            "balances": [],
            "positions": [],
            "recent_orders": [],
            "recent_fills": [],
            "synced_trace_ids": [],
        }

    t0 = time.perf_counter()
    try:
        bal_res = _signed_get(base_url, used_key, used_secret, "/v2/wallet/balances")
        if bal_res["status_code"] in {401, 403}:
            err_msg = bal_res["data"].get("error") or bal_res["data"]
            log_integration_event(
                db,
                integration_name="delta_authenticated_api",
                status="FAILED",
                latency_ms=round((time.perf_counter() - t0) * 1000.0, 2),
                message=f"Delta signed auth rejected ({bal_res['status_code']}).",
                detail={"base_url": base_url},
            )
            return {
                "authenticated": False,
                "environment": environment,
                "base_url": base_url,
                "error": f"Delta authentication failed (HTTP {bal_res['status_code']}): {str(err_msg)[:180]}",
                "balances": [],
                "positions": [],
                "recent_orders": [],
                "recent_fills": [],
                "synced_trace_ids": [],
            }

        pos_res = _signed_get(base_url, used_key, used_secret, "/v2/positions/margined")
        ord_res = _signed_get(base_url, used_key, used_secret, "/v2/orders", "?page_size=10")
        fill_res = _signed_get(base_url, used_key, used_secret, "/v2/fills", "?page_size=10")
        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)

        balances = (bal_res["data"].get("result") or [])[:10]
        positions = (pos_res["data"].get("result") or [])[:10]
        orders = (ord_res["data"].get("result") or [])[:10]
        fills = (fill_res["data"].get("result") or [])[:10]

        synced_trace_ids: list[str] = []
        if sync_traces:
            synced_trace_ids = _ingest_real_delta_orders_into_traces(db, orders, fills, base_url)

        log_integration_event(
            db,
            integration_name="delta_authenticated_api",
            status="CONNECTED",
            latency_ms=latency_ms,
            message=f"Authenticated Delta {environment}: {len(balances)} balances, {len(orders)} orders, {len(fills)} fills.",
            detail={"base_url": base_url, "synced_traces": len(synced_trace_ids)},
        )

        return {
            "authenticated": True,
            "environment": environment,
            "base_url": base_url,
            "key_prefix": f"{used_key[:4]}***",
            "latency_ms": latency_ms,
            "balances": [
                {
                    "asset": b.get("asset_symbol") or b.get("asset_id"),
                    "balance": b.get("balance"),
                    "available_balance": b.get("available_balance"),
                }
                for b in balances
            ],
            "positions": positions,
            "recent_orders": orders,
            "recent_fills": fills,
            "synced_trace_ids": synced_trace_ids,
            "error": None,
        }
    except Exception as exc:
        return {
            "authenticated": False,
            "environment": environment,
            "base_url": base_url,
            "error": f"{type(exc).__name__}: {str(exc)[:180]}",
            "balances": [],
            "positions": [],
            "recent_orders": [],
            "recent_fills": [],
            "synced_trace_ids": [],
        }


def _ingest_real_delta_orders_into_traces(
    db: Session,
    orders: list[dict[str, Any]],
    fills: list[dict[str, Any]],
    source_url: str,
) -> list[str]:
    """Convert real signed Delta Exchange orders/fills into Unified Execution Traces safely."""
    synced: list[str] = []
    now = datetime.now(timezone.utc)

    for ord_item in orders[:5]:
        ext_id = str(ord_item.get("id") or uuid.uuid4().hex[:8])
        trace_id = f"trc_delta_live_{ext_id}"
        existing = db.query(Trace).filter(Trace.trace_id == trace_id).first()
        if existing:
            synced.append(trace_id)
            continue

        sym = str(ord_item.get("product_symbol") or "BTCUSD")
        side = str(ord_item.get("side") or "buy").upper()
        req_qty = float(ord_item.get("size") or 1)
        unfilled = float(ord_item.get("unfilled_size") or 0)
        filled_qty = max(0.0, req_qty - unfilled)
        state = str(ord_item.get("state") or "closed").lower()

        if state in {"cancelled", "rejected"}:
            exec_res = "REJECTED_EXCHANGE"
            st = "OPEN_INCIDENT"
        elif unfilled > 0 and filled_qty > 0:
            exec_res = "PARTIAL_FILL"
            st = "OPEN_INCIDENT"
        else:
            exec_res = "SUCCESS"
            st = "HEALTHY"

        trace = Trace(
            trace_id=trace_id,
            bot_id="delta_api_account_sync",
            instrument=sym,
            strategy_name="Delta_Authenticated_API_Sync",
            expected_side=side if side in {"BUY", "SELL"} else "BUY",
            expected_qty=req_qty,
            observed_qty=filled_qty,
            expected_order_count=1,
            observed_order_count=1,
            execution_result=exec_res,
            status=st,
            is_simulated=False,
            scenario_key="delta_live_account_sync",
            started_at=now,
            completed_at=now,
        )
        db.add(trace)
        db.flush()

        ev1 = ExecutionEvent(
            trace_id=trace_id,
            event_id=f"evt_live_{ext_id}_01",
            event_type="EXCHANGE_ACK",
            sequence_index=1,
            branch_id="main",
            bot_id="delta_api_account_sync",
            instrument=sym,
            order_id=ext_id,
            event_timestamp=now,
            timestamp_precision="seconds",
            is_simulated_timestamp=False,
            source=source_url,
            payload_hash=hashlib.sha256(f"{ext_id}:{sym}:{req_qty}".encode()).hexdigest(),
            sanitized_payload={
                "order_id": ext_id,
                "symbol": sym,
                "side": side,
                "size": req_qty,
                "unfilled_size": unfilled,
                "state": state,
                "order_type": ord_item.get("order_type"),
                "limit_price": ord_item.get("limit_price"),
            },
            status="SUCCESS" if exec_res == "SUCCESS" else "WARNING",
            correlation_info={"source": "delta_v2_signed_orders"},
            related_event_ids=[],
            evidence_summary=f"Synced live Delta order {ext_id} ({sym} state={state}, filled={filled_qty}/{req_qty}).",
        )
        db.add(ev1)

        sim_ord = SimulatedOrder(
            order_id=f"delta_ord_{ext_id}",
            trace_id=trace_id,
            client_order_id=ord_item.get("client_order_id"),
            instrument=sym,
            side=side if side in {"BUY", "SELL"} else "BUY",
            requested_qty=req_qty,
            filled_qty=filled_qty,
            limit_price=float(ord_item["limit_price"]) if ord_item.get("limit_price") else None,
            avg_fill_price=float(ord_item["average_fill_price"]) if ord_item.get("average_fill_price") else None,
            status=state.upper(),
            created_at=now,
        )
        db.add(sim_ord)
        db.commit()

        investigate_trace(db, trace_id)
        get_or_create_replay(db, trace_id)
        generate_report_for_trace(db, trace_id)
        synced.append(trace_id)

    if synced:
        compute_pattern_intelligence(db)
    return synced
