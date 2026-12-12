"""Tests for Custom Scenario Lab simulator, slippage scenario, settings persistence, and adapters."""


def test_custom_simulation_idempotency_toggle_and_validation(client):
    # 1. Duplicate webhook WITHOUT idempotency -> DOUBLE_EXECUTED
    r_no_idem = client.post(
        "/api/simulations/run",
        json={
            "instrument": "BTC-PERP",
            "side": "BUY",
            "intended_qty": 2.0,
            "webhook_deliveries": 2,
            "ack_delay_ms": 2600,
            "retry_interval_ms": 3000,
            "auth_valid": True,
            "rate_limit_hit": False,
            "liquidity_profile": "DEEP",
            "idempotency_enabled": False,
            "idempotency_window_sec": 30,
        },
    )
    assert r_no_idem.status_code == 200
    d1 = r_no_idem.json()
    assert d1["trace"]["execution_result"] == "DOUBLE_EXECUTED"
    assert d1["trace"]["observed_qty"] == 4.0
    assert d1["trace"]["observed_order_count"] == 2
    assert d1["investigation"]["fault_domain"] == "DUPLICATE_EXECUTION"

    # 2. Identical config WITH idempotency -> duplicate order prevented (1 order, 2.0 BTC)
    r_with_idem = client.post(
        "/api/simulations/run",
        json={
            "instrument": "BTC-PERP",
            "side": "BUY",
            "intended_qty": 2.0,
            "webhook_deliveries": 2,
            "ack_delay_ms": 2600,
            "retry_interval_ms": 3000,
            "auth_valid": True,
            "rate_limit_hit": False,
            "liquidity_profile": "DEEP",
            "idempotency_enabled": True,
            "idempotency_window_sec": 30,
        },
    )
    assert r_with_idem.status_code == 200
    d2 = r_with_idem.json()
    assert d2["trace"]["execution_result"] == "DELAYED_ACK"
    assert d2["trace"]["observed_qty"] == 2.0
    assert d2["trace"]["observed_order_count"] == 1
    assert d2["investigation"]["fault_domain"] == "NETWORK"

    # 2b. Low latency + idempotency -> SUCCESS / NO_INCIDENT
    r_clean = client.post(
        "/api/simulations/run",
        json={
            "instrument": "BTC-PERP",
            "side": "BUY",
            "intended_qty": 2.0,
            "webhook_deliveries": 2,
            "ack_delay_ms": 150,
            "retry_interval_ms": 500,
            "auth_valid": True,
            "rate_limit_hit": False,
            "liquidity_profile": "DEEP",
            "idempotency_enabled": True,
            "idempotency_window_sec": 30,
        },
    )
    assert r_clean.status_code == 200
    d3 = r_clean.json()
    assert d3["trace"]["execution_result"] == "SUCCESS"
    assert d3["trace"]["observed_qty"] == 2.0
    assert d3["trace"]["observed_order_count"] == 1
    assert d3["investigation"]["fault_domain"] == "NO_INCIDENT"

    # 3. Invalid config rejected with 422
    bad = client.post(
        "/api/simulations/run",
        json={"instrument": "BTC-PERP", "intended_qty": -5.0, "webhook_deliveries": 99},
    )
    assert bad.status_code == 422


def test_slippage_scenario_and_settings_and_adapters(client):
    client.post("/api/demo/load")

    # Slippage scenario
    inv = client.post("/api/traces/trc_delta_slippage08/investigate").json()
    assert inv["fault_domain"] == "SLIPPAGE"
    assert inv["evidence_strength"] == "STRONG_CORROBORATED"
    assert len(inv["alternative_explanations"]) >= 1

    # Settings persistence
    s_put = client.put(
        "/api/settings",
        json={"idempotency_window_sec": 45, "latency_warning_threshold_ms": 1500, "judge_demo_mode": True},
    )
    assert s_put.status_code == 200
    assert s_put.json()["idempotency_window_sec"] == 45
    assert s_put.json()["judge_demo_mode"] is True

    s_get = client.get("/api/settings").json()
    assert s_get["idempotency_window_sec"] == 45
    assert s_get["latency_warning_threshold_ms"] == 1500

    # Adapter examples + TradingView ingestion
    ex = client.get("/api/adapters/examples").json()
    assert "tradingview_webhook_example" in ex
    tv_res = client.post("/api/adapters/tradingview/ingest", json=ex["tradingview_webhook_example"])
    assert tv_res.status_code == 200
    assert tv_res.json()["trace_id"].startswith("trc_delta_")
