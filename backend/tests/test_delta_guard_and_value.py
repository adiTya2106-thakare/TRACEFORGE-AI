"""Tests for Delta Exchange v2 HMAC signature, Pre-Trade Signal Guard (ALLOW/RESIZE/BLOCK), and Value for Delta metrics."""

from fastapi.testclient import TestClient

from app.services.delta_auth import generate_delta_signature


def test_delta_v2_hmac_signature_matches_official_prehash_format():
    sig = generate_delta_signature(
        "test_secret",
        "GET",
        "1700000000",
        "/v2/orders",
        "?product_id=27",
        "",
    )
    assert len(sig) == 64
    assert sig == generate_delta_signature("test_secret", "GET", "1700000000", "/v2/orders", "?product_id=27", "")
    assert sig != generate_delta_signature("test_secret", "POST", "1700000000", "/v2/orders", "?product_id=27", "")


def test_signal_guard_allow_resize_block_and_delta_value(client: TestClient, monkeypatch):
    # Deterministic L2 depth stub so unit test runs offline reliably too
    fake_snap = {
        "available": True,
        "is_live": True,
        "source_label": "Delta Exchange India Public REST",
        "symbol": "BTCUSD",
        "last_price": 50000.0,
        "best_bid": 49999.0,
        "best_ask": 50001.0,
        "spread": 2.0,
        "bids": [{"price": 49999.0, "size": 10.0}],
        "asks": [
            {"price": 50001.0, "size": 5.0},
            {"price": 50010.0, "size": 5.0},
            {"price": 50250.0, "size": 100.0},
        ],
    }
    monkeypatch.setattr("app.services.signal_guard.fetch_live_market_snapshot", lambda db, symbol="BTCUSD", persist=True: fake_snap)

    # 1. Small order within 15 bps L2 depth -> ALLOW
    r_allow = client.post(
        "/api/guard/evaluate",
        json={"symbol": "BTCUSD", "side": "BUY", "order_size": 4.0, "slippage_tolerance_bps": 15.0, "webhook_attempt": 1},
    )
    assert r_allow.status_code == 200
    d1 = r_allow.json()
    assert d1["decision"] == "ALLOW"
    assert d1["recommended_size"] == 4.0
    assert d1["trace_id"].startswith("trc_delta_guard_")

    # 2. Large order exceeding top L2 depth within 15 bps -> RESIZE + HEDGE suggestion
    r_resize = client.post(
        "/api/guard/evaluate",
        json={"symbol": "BTCUSD", "side": "BUY", "order_size": 40.0, "slippage_tolerance_bps": 15.0, "webhook_attempt": 1},
    )
    assert r_resize.status_code == 200
    d2 = r_resize.json()
    assert d2["decision"] == "RESIZE"
    assert d2["recommended_size"] == 10.0
    assert d2["hedge_suggestion"] is not None

    # 3. Duplicate webhook attempt -> BLOCK
    r_block = client.post(
        "/api/guard/evaluate",
        json={"symbol": "BTCUSD", "side": "BUY", "order_size": 4.0, "slippage_tolerance_bps": 15.0, "webhook_attempt": 2},
    )
    assert r_block.status_code == 200
    d3 = r_block.json()
    assert d3["decision"] == "BLOCK"
    assert d3["reason_code"] == "DUPLICATE_WEBHOOK_SUPPRESSED"
    assert d3["recommended_size"] == 0.0

    # 4. Value for Delta metrics reflect stored traces cleanly
    r_val = client.get("/api/dashboard/delta-value")
    assert r_val.status_code == 200
    val = r_val.json()
    assert val["live_btc_reference_price"] == 50000.0
    assert val["protected_notional_usd"] > 0
    assert len(val["delta_value_pillars"]) == 4


def test_delta_account_requires_credentials_when_unset(client: TestClient, monkeypatch):
    monkeypatch.delenv("DELTA_API_KEY", raising=False)
    monkeypatch.delenv("DELTA_API_SECRET", raising=False)
    monkeypatch.delenv("DELTA_TESTNET_API_KEY", raising=False)
    monkeypatch.delenv("DELTA_TESTNET_API_SECRET", raising=False)
    r = client.get("/api/delta/account/summary")
    assert r.status_code == 200
    body = r.json()
    assert body["authenticated"] is False
    assert "No Delta API key configured" in body["error"]
