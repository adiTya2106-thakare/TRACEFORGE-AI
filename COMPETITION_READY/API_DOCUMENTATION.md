# TRACEFORGE AI — API Documentation

**Base URL:** `http://127.0.0.1:8000`  
**Swagger Interactive Docs:** `http://127.0.0.1:8000/docs`

---

## Core Endpoints

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Engine health, SQLite status, trace count, and `SAFETY_POLICY` |
| `GET` | `/api/dashboard/summary` | Database-derived KPIs, chart series, recent traces, featured incident |
| `GET` | `/api/traces` | Searchable, filterable, sortable, paginated execution traces |
| `GET` | `/api/traces/{trace_id}` | Unified trace detail including events, `webhook_deliveries`, `simulated_orders`, and investigation |
| `POST` | `/api/traces/ingest` | Idempotent event ingestion with secret redaction & SHA-256 correlation |
| `GET` | `/api/traces/{trace_id}/timeline` | Chronological timeline nodes, branching lanes, latency deltas, and integrity warnings |
| `POST` | `/api/traces/{trace_id}/investigate` | Executes investigation engine and updates persisted findings, replay, report, and patterns |
| `GET` | `/api/incidents` | Filterable incident list (`category`, `severity`) |
| `GET` | `/api/incidents/{incident_id}` | Individual incident + linked trace & investigation |
| `PATCH` | `/api/investigations/{investigation_id}/review` | Updates human-review status (`PENDING_REVIEW`, `APPROVED`, `DISMISSED`) |
| `GET` | `/api/replay/{trace_id}` | Deterministic original vs counterfactual replay & synthetic L2 order book |
| `POST` | `/api/simulations/run` | Custom Scenario Lab simulation generator & dynamic forensic analysis |
| `GET` | `/api/patterns` | Cross-trace pattern intelligence & dataset adequacy notice |
| `GET` | `/api/reports` | List all generated forensic reports |
| `GET` | `/api/reports/{trace_id}` | Retrieve/generate full forensic report payload |
| `GET` | `/api/reports/{trace_id}/export?format=pdf\|json\|html` | Download binary PDF, JSON, or print-friendly HTML |
| `POST` | `/api/demo/load?force_reload=false` | Idempotent load of the 9 canonical demo traces |
| `DELETE` | `/api/demo/reset` | Wipe all stored telemetry tables |
| `GET` / `PUT` | `/api/settings` | Read and persist diagnostic thresholds & Judge Demo Mode |
| `GET` | `/api/adapters/examples` | Example payloads for TradingView & simulated Delta REST/WS adapters |
| `POST` | `/api/webhooks/tradingview` | Local TradingView-style webhook ingestion endpoint (persists + broadcasts via WS) |
| `WS` | `/ws/events` | Real-time WebSocket stream of newly ingested events & simulations |
| `POST` | `/api/adapters/tradingview/ingest` | Alias TradingView webhook ingestion adapter |
| `POST` | `/api/adapters/delta-sim/rest` | Simulated Delta-style REST event adapter |
| `POST` | `/api/adapters/delta-sim/ws` | Simulated Delta-style WebSocket event adapter |

---

## Example: Custom Simulation Request (`POST /api/simulations/run`)

```json
{
  "instrument": "BTC-PERP",
  "side": "BUY",
  "intended_qty": 2.0,
  "webhook_deliveries": 2,
  "ack_delay_ms": 2600,
  "retry_interval_ms": 3200,
  "auth_valid": true,
  "rate_limit_hit": false,
  "liquidity_profile": "DEEP",
  "idempotency_enabled": false,
  "idempotency_window_sec": 30,
  "bot_id": "bot_sim_lab_01"
}
```
