# TRACEFORGE AI — REST, WebSocket & Webhook API Reference

Base URL: `http://127.0.0.1:8000` (Swagger UI at `/docs`). Frontend Vite dev server proxies `/api/*` and `/ws/*` cleanly to `127.0.0.1:8000`.

## Core Health, Telemetry & Settings
- `GET /api/health` — Backend status, SQLite count, `gemini_configured`, `ai_status`, `delta_ws_state`, `delta_ws_connected`, read-only `safety_policy`
- `GET /api/dashboard/summary` — Database-calculated metrics, severity/fault-domain distributions, recent activity, featured Phantom incident
- `GET /api/settings` | `PUT /api/settings` — Persistent investigation mode, idempotency window, latency/slippage thresholds, judge mode

## Unified Execution Traces & Forensic Investigations
- `GET /api/traces` — Paginated trace search/filter/sort (`search`, `instrument`, `status`, `execution_result`, `page`, `page_size`)
- `GET /api/traces/{trace_id}` — Correlated events, webhook deliveries, simulated orders, incidents, latest investigation
- `POST /api/traces/ingest` — Deterministic event ingestion & secret redaction
- `GET /api/traces/{trace_id}/timeline` — Chronology, branch graph lanes, delta timings, `first_deviation_event_id`, timestamp warnings
- `POST /api/traces/{trace_id}/investigate` — Runs deterministic rules + optional evidence-grounded Gemini synthesis (`gemini-3.5-flash-lite`)
- `GET /api/incidents` | `GET /api/incidents/{incident_id}` | `PATCH /api/investigations/{investigation_id}/review`

## Replay, Scenario Lab, Patterns & Reports
- `GET /api/replay/{trace_id}` — Deterministic chronological playback + counterfactual deduplication comparison + synthetic L2 orderbook
- `POST /api/simulations/run` — Generates dynamic traces, events, investigations & replays from custom parameters
- `GET /api/patterns` — Cross-trace anomaly aggregation and dataset adequacy notice
- `GET /api/reports` | `GET /api/reports/{trace_id}` | `GET /api/reports/{trace_id}/export?format=pdf|json|html`

## Delta Exchange India Public Market Telemetry
- `GET /api/markets/products` — Live perpetuals metadata from `api.india.delta.exchange`
- `GET /api/markets/snapshot?symbol=BTCUSD&persist=true` — Ticker, L2 depth, recent trades + offline persisted fallback
- `GET /api/markets/candles?symbol=BTCUSD&resolution=5m&hours=4` — Historical OHLC candles
- `GET /api/markets/stream-status` — Live WebSocket manager telemetry (`wss://socket.india.delta.exchange`)
- `POST /api/markets/test-rest?symbol=BTCUSD` | `POST /api/markets/test-ws` — On-demand live connectivity checks

## TradingView Webhook Receiver & Integrations
- `POST /api/webhooks/tradingview` — Validated JSON / `text/plain` webhook ingestion (64KB cap, optional `x-webhook-secret` / passphrase check)
- `POST /api/webhooks/tradingview/test` — Local verified test ingestion tagged `source_mode="local_test"`
- `GET /api/webhooks/tradingview/status` — Receiver counts (`external_alerts_received` vs `local_test_alerts_received`), IP/TLS requirements, history
- `GET /api/integrations/status` | `POST /api/integrations/{integration_id}/test` — Live health for all 7 platform integrations

## Live Streaming WebSocket
- `WS /ws/events` — Emits `CONNECTED`, `PONG` (on `"ping"`), `EVENT_INGESTED`, `SIMULATION_COMPLETED`, and real-time `DELTA_MARKET_UPDATE` frames
