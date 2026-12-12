"""Tests for Delta Exchange India REST/WS, Testnet, TradingView webhook receiver, and Integrations Centre."""


def test_tradingview_webhook_external_vs_local_and_validation(client):
    # 1. Standard TradingView text/plain JSON alert (external_webhook)
    r_ext = client.post(
        "/api/webhooks/tradingview",
        content='{"ticker": "BTCUSD", "action": "buy", "qty": 2, "price": 47750.5, "signal_id": "sig_tv_ext_01"}',
        headers={"Content-Type": "text/plain"},
    )
    assert r_ext.status_code == 200
    d_ext = r_ext.json()
    assert d_ext["source_mode"] == "external_webhook"
    assert d_ext["trace_id"].startswith("trc_delta_")

    # 2. Local test webhook
    r_loc = client.post(
        "/api/webhooks/tradingview/test",
        json={"ticker": "ETHUSD", "action": "SELL", "qty": 4, "signal_id": "sig_tv_loc_01"},
    )
    assert r_loc.status_code == 200
    assert r_loc.json()["source_mode"] == "local_test"

    # 3. Malformed payload rejected cleanly with 400
    r_bad = client.post("/api/webhooks/tradingview", content="not valid json", headers={"Content-Type": "text/plain"})
    assert r_bad.status_code == 400

    # 4. Status reflects external vs local counts accurately
    st = client.get("/api/webhooks/tradingview/status").json()
    assert st["external_alerts_received"] == 1
    assert st["local_test_alerts_received"] == 1
    assert st["actual_external_alert_received"] is True
    assert len(st["history"]) == 2


def test_integrations_status_and_live_delta_india_connectivity(client):
    st = client.get("/api/integrations/status")
    assert st.status_code == 200
    body = st.json()
    ids = {item["id"] for item in body["integrations"]}
    assert {
        "delta_rest",
        "delta_ws",
        "tradingview_webhook",
        "gemini_ai",
        "sqlite_db",
        "app_ws",
        "delta_testnet",
    }.issubset(ids)

    # Live Delta India REST test
    rest_test = client.post("/api/markets/test-rest?symbol=BTCUSD")
    assert rest_test.status_code == 200
    rest_data = rest_test.json()
    if rest_data["available"]:
        assert rest_data["is_live"] is True
        assert rest_data["last_price"] > 0
        assert len(rest_data["bids"]) > 0
        assert len(rest_data["asks"]) > 0

    # Live Delta India WS test
    ws_test = client.post("/api/markets/test-ws")
    assert ws_test.status_code == 200
    ws_data = ws_test.json()
    if ws_data["connected"]:
        assert ws_data["sample_message"]["symbol"] in {"BTCUSD", "ETHUSD"}

    # Live Delta India Candles
    candles = client.get("/api/markets/candles?symbol=BTCUSD&resolution=5m&hours=2")
    assert candles.status_code == 200
    if candles.json()["available"]:
        assert len(candles.json()["candles"]) > 0

    # Delta Testnet check
    tn = client.post("/api/integrations/delta_testnet/test")
    assert tn.status_code == 200
