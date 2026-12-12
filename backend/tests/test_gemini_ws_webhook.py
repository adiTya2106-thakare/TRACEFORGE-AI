"""Tests for Google Gemini SDK integration, deterministic fallback, WebSocket streaming, and TradingView webhook."""

import types
import app.services.gemini_ai as gemini_ai


def test_gemini_synthesis_success_and_error_fallback(monkeypatch):
    bundle = {
        "trace_id": "trc_delta_test_ai",
        "instrument": "BTC-PERP",
        "fault_domain": "DUPLICATE_EXECUTION",
        "supporting_event_ids": ["evt_1", "evt_2"],
    }

    # 1. No API key -> DETERMINISTIC_FALLBACK
    monkeypatch.setattr(gemini_ai, "get_gemini_config", lambda: ("", "gemini-2.5-flash"))
    text, mode, status = gemini_ai.synthesize_with_gemini(bundle)
    assert text is None
    assert mode == "DETERMINISTIC_FALLBACK"
    assert status == "fallback_no_api_key"

    # 2. Valid API key + mocked Gemini client -> GEMINI_EVIDENCE_GROUNDED
    monkeypatch.setattr(gemini_ai, "get_gemini_config", lambda: ("test_fake_key_never_logged", "gemini-2.5-flash"))

    class FakeModels:
        def generate_content(self, **_kwargs):
            return types.SimpleNamespace(
                text="Observed evt_1 and evt_2 with identical payload hash triggered duplicate execution."
            )

    fake_factory = lambda _k: types.SimpleNamespace(models=FakeModels())
    text2, mode2, status2 = gemini_ai.synthesize_with_gemini(bundle, client_factory=fake_factory)
    assert mode2 == "GEMINI_EVIDENCE_GROUNDED"
    assert status2 == "gemini_active"
    assert "evt_1" in text2
    assert "test_fake_key_never_logged" not in text2

    # 3. API error -> graceful DETERMINISTIC_FALLBACK
    class BrokenModels:
        def generate_content(self, **_kwargs):
            raise RuntimeError("Simulated upstream timeout")

    broken_factory = lambda _k: types.SimpleNamespace(models=BrokenModels())
    text3, mode3, status3 = gemini_ai.synthesize_with_gemini(bundle, client_factory=broken_factory)
    assert text3 is None
    assert mode3 == "DETERMINISTIC_FALLBACK"
    assert status3 == "fallback_api_error"


def test_tradingview_webhook_endpoint_and_health_secret_safety(client):
    # Ensure health never exposes secret key and reports AI & WS status
    health = client.get("/api/health").json()
    assert "ai_status" in health
    assert "websocket_endpoint" in health
    assert "GEMINI_API_KEY" not in str(health)

    # Send two TradingView webhook deliveries with identical signal_id
    alert = {
        "strategy": "TV_Live_Webhook_Test",
        "signal_id": "sig_tv_live_555",
        "bot_id": "bot_tv_test",
        "instrument": "ETH-PERP",
        "action": "BUY",
        "qty": 3.0,
        "attempt": 1,
    }
    r1 = client.post("/api/webhooks/tradingview", json=alert)
    assert r1.status_code == 200
    tid = r1.json()["trace_id"]

    alert_retry = dict(alert, attempt=2)
    r2 = client.post("/api/webhooks/tradingview", json=alert_retry)
    assert r2.status_code == 200
    assert r2.json()["trace_id"] == tid

    detail = client.get(f"/api/traces/{tid}").json()
    assert len(detail["webhook_deliveries"]) == 2


def test_websocket_event_stream_receives_connected_and_ping_pong(client):
    with client.websocket_connect("/ws/events") as ws:
        hello = ws.receive_json()
        assert hello["type"] == "CONNECTED"
        ws.send_text("ping")
        pong = ws.receive_json()
        assert pong["type"] == "PONG"
