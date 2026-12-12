# TRACEFORGE AI — API Documentation

Base URL: `http://127.0.0.1:8000`  
Interactive Swagger UI: `http://127.0.0.1:8000/docs`

---

## 1. Health & Safety

### `GET /api/health`
Returns backend health, SQLite connection state, stored trace count, and read-only safety policy.

**Example Response:**
```json
{
  "status": "ok",
  "app_name": "TRACEFORGE AI",
  "version": "1.0.0-prototype",
  "database_connected": true,
  "stored_traces": 8,
  "demo_mode": true,
  "safety_policy": {
    "read_only_mode": true,
    "can_place_real_orders": false,
    "requires_human_approval_for_changes": true
  }
}
```

---

## 2. Dashboard

### `GET /api/dashboard/summary`
Returns live aggregated KPIs (`total_execution_traces`, `total_incidents`, `open_investigations`, `duplicate_execution_alerts`, `authentication_failures`, `rate_limit_events`), chart series (`category_distribution`, `severity_distribution`, `events_over_time`, `incident_trends`), recent traces, and the featured incident (`trc_delta_phantom01`).

---

## 3. Execution Traces & Ingestion

### `GET /api/traces`
Query parameters: `search`, `status`, `execution_result`, `instrument`, `bot_id`, `sort_by`, `sort_dir` (`asc`/`desc`), `page`, `page_size`.

### `POST /api/traces/ingest`
Idempotently ingests an execution event, redacts sensitive keys, computes SHA-256 payload digest, and correlates to an existing or new `trc_delta_*` trace.

**Example Request:**
```json
{
  "event_id": "evt_custom_01",
  "event_type": "WEBHOOK_RECEIVED",
  "bot_id": "bot_delta_btc_01",
  "instrument": "BTC-PERP",
  "expected_side": "BUY",
  "expected_qty": 2.0,
  "source": "WebhookGateway",
  "status": "SUCCESS",
  "correlation_info": { "signal_id": "sig_demo_1" },
  "payload": { "signal_id": "sig_demo_1", "side": "BUY", "qty": 2.0 }
}
```

### `GET /api/traces/{trace_id}`
Returns full trace metadata, correlated `events`, `incidents`, and `latest_investigation`.

### `GET /api/traces/{trace_id}/timeline`
Returns chronological timeline nodes, elapsed inter-event milliseconds, `first_deviation_event_id`, and integrity `warnings`.

### `POST /api/traces/{trace_id}/investigate`
Runs the deterministic root-cause investigator, updates `InvestigationResult`, `Incident`, `ReplaySession`, `Report`, and `PatternRecord`.

---

## 4. Incidents & Human Review

### `GET /api/incidents`
Optional filters: `category`, `severity`.

### `GET /api/incidents/{incident_id}`
Returns incident detail with embedded trace summary and investigation.

### `PATCH /api/investigations/{investigation_id}/review`
Updates human review status (`PENDING_REVIEW`, `APPROVED`, `DISMISSED`).

```json
{ "human_review_status": "APPROVED" }
```

---

## 5. Replay Laboratory

### `GET /api/replay/{trace_id}`
Returns original recorded events, simulated counterfactual sequence, outcome exposure comparison, and a simulated Level-2 order-book snapshot.

---

## 6. Pattern Intelligence

### `GET /api/patterns`
Returns dataset adequacy notice, category counts, bot breakdown, and detected recurring patterns.

---

## 7. Forensic Reports

### `GET /api/reports`
Lists all generated forensic reports.

### `GET /api/reports/{trace_id}`
Generates or retrieves the full forensic report payload for `trace_id`.

### `GET /api/reports/{trace_id}/export?format=json|html`
Downloads structured JSON (`format=json`) or renders print-friendly HTML (`format=html`).

---

## 8. Demo Management

### `POST /api/demo/load?force_reload=true`
Loads the 6 canonical scenarios plus 2 recurring pattern traces into SQLite.

### `DELETE /api/demo/reset`
Clears all traces, events, incidents, investigations, replays, reports, and patterns from SQLite.
