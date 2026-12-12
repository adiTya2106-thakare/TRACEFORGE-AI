"""Comprehensive live verification of Gemini API, SQLite DB, all REST endpoints, and WebSocket."""

from __future__ import annotations

import asyncio
import json
import sys
import uuid
from pathlib import Path

import httpx
import websockets

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.config import get_gemini_config  # noqa: E402
from google import genai  # noqa: E402

API_BASE = "http://127.0.0.1:8000"
WS_URL = "ws://127.0.0.1:8000/ws/events"


async def verify_websocket_and_live_push() -> dict:
    async with websockets.connect(WS_URL) as ws:
        hello = json.loads(await asyncio.wait_for(ws.recv(), timeout=5))
        assert hello["type"] == "CONNECTED"
        await ws.send("ping")
        pong = json.loads(await asyncio.wait_for(ws.recv(), timeout=5))
        assert pong["type"] == "PONG"

        # Trigger a live webhook ingestion and verify WS receives EVENT_INGESTED push
        # (Skip intermediate DELTA_MARKET_UPDATE broadcasts while waiting for EVENT_INGESTED)
        sig_id = f"sig_ws_verify_{uuid.uuid4().hex[:6]}"
        async with httpx.AsyncClient(base_url=API_BASE, timeout=30.0) as client:
            r = await client.post(
                "/api/webhooks/tradingview/test",
                json={
                    "strategy": "WS_Live_Verify",
                    "signal_id": sig_id,
                    "bot_id": "bot_ws_verify",
                    "instrument": "ETH-PERP",
                    "action": "BUY",
                    "qty": 1.5,
                    "attempt": 1,
                },
            )
            assert r.status_code == 200
            tid = r.json()["trace_id"]

        pushed = None
        for _ in range(15):
            msg = json.loads(await asyncio.wait_for(ws.recv(), timeout=5))
            if msg.get("type") == "EVENT_INGESTED" and msg.get("trace_id") == tid:
                pushed = msg
                break
        assert pushed is not None, "Did not receive EVENT_INGESTED over WebSocket"
        return {"ws_connected": True, "heartbeat_pong": True, "live_push_trace_id": tid}


def main():
    # 1. Direct Gemini API test (never printing API key)
    key, model = get_gemini_config()
    assert key, "GEMINI_API_KEY is missing in backend/.env"
    g_client = genai.Client(api_key=key)
    g_resp = g_client.models.generate_content(
        model=model,
        contents="Confirm Gemini API connectivity by replying with the exact token: GEMINI_CONNECTED_OK",
    )
    gemini_ping = (g_resp.text or "").strip()
    assert "GEMINI_CONNECTED_OK" in gemini_ping

    # 2. All REST endpoints verification
    with httpx.Client(base_url=API_BASE, timeout=45.0) as c:
        endpoints_checked = []

        def check(method: str, path: str, **kwargs):
            res = c.request(method, path, **kwargs)
            assert res.status_code == 200, f"{method} {path} returned {res.status_code}: {res.text[:200]}"
            endpoints_checked.append(f"{method} {path} -> {res.status_code}")
            return res

        health = check("GET", "/api/health").json()
        assert health["status"] == "ok"
        assert health["database_connected"] is True
        assert health["gemini_configured"] is True
        assert health["ai_status"] == "gemini_ready"

        check("GET", "/docs")
        check("POST", "/api/demo/load?force_reload=false")
        dash = check("GET", "/api/dashboard/summary").json()
        assert dash["metrics"]["total_execution_traces"] >= 9

        traces = check("GET", "/api/traces?page=1&page_size=10").json()
        assert traces["total"] >= 9

        check("GET", "/api/traces/trc_delta_phantom01")
        check("GET", "/api/traces/trc_delta_phantom01/timeline")

        # 3. Run Phantom Double-Execution investigation via real Gemini model
        s = check("PUT", "/api/settings", json={"investigation_mode": "GEMINI_EVIDENCE_GROUNDED"}).json()
        assert s["investigation_mode"] == "GEMINI_EVIDENCE_GROUNDED"

        inv1 = check("POST", "/api/traces/trc_delta_phantom01/investigate").json()
        assert inv1["investigation_mode"] == "GEMINI_EVIDENCE_GROUNDED"
        assert inv1["fault_domain"] == "DUPLICATE_EXECUTION"
        assert "[GEMINI AI ANALYSIS" in inv1["ai_explanation"]
        assert any(item["label"] == "AI-GENERATED EXPLANATION" for item in inv1["evidence_items"])

        # Verify dynamic (non-hardcoded) behavior on a newly simulated trace
        sim = check(
            "POST",
            "/api/simulations/run",
            json={
                "instrument": "SOL-PERP",
                "side": "SELL",
                "intended_qty": 12.0,
                "webhook_deliveries": 2,
                "ack_delay_ms": 2800,
                "retry_interval_ms": 3100,
                "auth_valid": True,
                "rate_limit_hit": False,
                "liquidity_profile": "DEEP",
                "idempotency_enabled": False,
                "idempotency_window_sec": 30,
            },
        ).json()
        assert sim["investigation"]["investigation_mode"] == "GEMINI_EVIDENCE_GROUNDED"
        assert sim["investigation"]["ai_explanation"] != inv1["ai_explanation"]
        assert "SOL-PERP" in sim["investigation"]["ai_explanation"]

        # Remaining REST endpoints
        incidents = check("GET", "/api/incidents").json()
        assert len(incidents) >= 7
        check("GET", f"/api/incidents/{incidents[0]['incident_id']}")
        check("GET", "/api/replay/trc_delta_phantom01")
        check("GET", "/api/patterns")
        check("GET", "/api/reports")
        check("GET", "/api/reports/trc_delta_phantom01")
        pdf = check("GET", "/api/reports/trc_delta_phantom01/export?format=pdf")
        assert pdf.content.startswith(b"%PDF")
        check("GET", "/api/reports/trc_delta_phantom01/export?format=json")
        check("GET", "/api/reports/trc_delta_phantom01/export?format=html")
        check("GET", "/api/settings")
        check("GET", "/api/adapters/examples")

    # 4. WebSocket connectivity + live event push
    ws_result = asyncio.run(verify_websocket_and_live_push())

    result = {
        "gemini_model": model,
        "gemini_ping": gemini_ping,
        "database_connected": health["database_connected"],
        "stored_traces": health["stored_traces"],
        "phantom_investigation_mode": inv1["investigation_mode"],
        "phantom_ai_explanation": inv1["ai_explanation"],
        "custom_sim_trace_id": sim["trace"]["trace_id"],
        "custom_sim_ai_explanation": sim["investigation"]["ai_explanation"],
        "websocket": ws_result,
        "endpoints_verified_count": len(endpoints_checked),
        "endpoints_verified": endpoints_checked,
    }
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
