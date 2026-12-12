"""Tests for timeline reconstruction and root-cause investigation across all 6 scenarios."""


def test_all_six_scenarios_investigated_accurately(client):
    client.post("/api/demo/load")

    cases = [
        ("trc_delta_phantom01", "DUPLICATE_EXECUTION", "evt_ph_10", "evt_ph_09"),
        ("trc_delta_authfail02", "AUTH", "evt_au_04", "evt_au_04"),
        ("trc_delta_ratelim03", "EXCHANGE", "evt_rl_04", "evt_rl_04"),
        ("trc_delta_netdelay04", "NETWORK", "evt_nd_06", "evt_nd_06"),
        ("trc_delta_partial05", "LIQUIDITY", "evt_pf_07", "evt_pf_07"),
        ("trc_delta_healthy06", "NO_INCIDENT", None, None),
    ]

    for trace_id, expected_domain, expected_inv_dev, expected_tl_dev in cases:
        inv_res = client.post(f"/api/traces/{trace_id}/investigate")
        assert inv_res.status_code == 200
        inv = inv_res.json()
        assert inv["fault_domain"] == expected_domain
        assert inv["deviation_event_id"] == expected_inv_dev
        assert len(inv["evidence_items"]) >= 2

        tl_res = client.get(f"/api/traces/{trace_id}/timeline")
        assert tl_res.status_code == 200
        tl = tl_res.json()
        assert tl["total_events"] >= 4
        assert tl["first_deviation_event_id"] == expected_tl_dev


def test_timeline_detects_out_of_order_timestamps_without_fabricating(client):
    r1 = client.post(
        "/api/traces/ingest",
        json={
            "trace_id": "trc_delta_ooo_test",
            "event_id": "evt_ooo_1",
            "event_type": "ORDER_SUBMITTED",
            "bot_id": "bot_ooo",
            "instrument": "BTC-PERP",
            "source": "AlgoBot",
            "event_timestamp": "2026-12-12T05:00:05Z",
            "order_id": "ord_ooo_1",
        },
    )
    assert r1.status_code == 200

    r2 = client.post(
        "/api/traces/ingest",
        json={
            "trace_id": "trc_delta_ooo_test",
            "event_id": "evt_ooo_2",
            "event_type": "AUTH_CHECK",
            "bot_id": "bot_ooo",
            "instrument": "BTC-PERP",
            "source": "AuthGuard",
            "event_timestamp": "2026-12-12T05:00:02Z",
        },
    )
    assert r2.status_code == 200

    tl = client.get("/api/traces/trc_delta_ooo_test/timeline").json()
    warning_codes = {w["code"] for w in tl["warnings"]}
    assert "OUT_OF_ORDER_TIMESTAMP" in warning_codes
    assert "MISSING_EXPECTED_EVENT" in warning_codes
    assert "MISSING_TERMINAL_OUTCOME" in warning_codes
