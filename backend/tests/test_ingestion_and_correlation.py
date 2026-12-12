"""Tests for trace creation, idempotent ingestion, secret redaction, and correlation."""


def test_ingest_creates_trace_sanitizes_secrets_and_correlates_duplicate_webhook(client):
    payload = {
        "signal_id": "sig_test_1001",
        "action": "BUY",
        "instrument": "BTC-PERP",
        "qty": 2.0,
        "api_secret": "super_secret_do_not_store",
        "authorization": "Bearer secret_token",
    }

    r1 = client.post(
        "/api/traces/ingest",
        json={
            "event_id": "evt_ing_01",
            "event_type": "WEBHOOK_RECEIVED",
            "bot_id": "bot_test_01",
            "instrument": "BTC-PERP",
            "expected_side": "BUY",
            "expected_qty": 2.0,
            "source": "WebhookGateway",
            "payload": payload,
            "status": "SUCCESS",
            "event_timestamp": "2026-12-12T04:00:00Z",
            "correlation_info": {"signal_id": "sig_test_1001"},
        },
    )
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["trace_id"].startswith("trc_delta_")
    assert d1["deduplicated"] is False

    # Idempotent replay of exact same event_id
    r_idem = client.post(
        "/api/traces/ingest",
        json={
            "event_id": "evt_ing_01",
            "event_type": "WEBHOOK_RECEIVED",
            "bot_id": "bot_test_01",
            "instrument": "BTC-PERP",
            "source": "WebhookGateway",
            "payload": payload,
        },
    )
    assert r_idem.status_code == 200
    assert r_idem.json()["deduplicated"] is True
    assert r_idem.json()["trace_id"] == d1["trace_id"]

    # Equivalent retry webhook without explicit trace_id correlates via matching SHA-256 hash / signal_id
    r2 = client.post(
        "/api/traces/ingest",
        json={
            "event_id": "evt_ing_02",
            "event_type": "WEBHOOK_RECEIVED",
            "bot_id": "bot_test_01",
            "instrument": "BTC-PERP",
            "source": "WebhookGateway",
            "payload": payload,
            "status": "DUPLICATE",
            "event_timestamp": "2026-12-12T04:00:03Z",
        },
    )
    assert r2.status_code == 200
    assert r2.json()["trace_id"] == d1["trace_id"]

    # Verify secrets were sanitized
    trace_detail = client.get(f"/api/traces/{d1['trace_id']}").json()
    assert trace_detail["event_count"] == 2
    for ev in trace_detail["events"]:
        assert ev["sanitized_payload"]["api_secret"] == "[REDACTED_SENSITIVE]"
        assert ev["sanitized_payload"]["authorization"] == "[REDACTED_SENSITIVE]"
        assert "super_secret_do_not_store" not in str(ev)
