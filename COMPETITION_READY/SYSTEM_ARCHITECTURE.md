# TRACEFORGE AI — System Architecture

## 1. End-to-End Architecture Diagram

```mermaid
flowchart LR
    WI["Webhook Ingestion\n(POST /api/traces/ingest\n& /api/adapters/*)"] --> ES["Event Storage (SQLite)\nTraces, Events, WebhookDeliveries,\nSimulatedOrders, Settings"]
    ES --> TC["Trace Correlation\n(trace_id, order_id, signal_id,\nSHA-256 Payload Hash)"]
    TC --> IE["Investigation Engine\n(Deterministic Rule Forensics +\nOptional Constrained AI Mode)"]
    IE --> EL["Evidence Layer\n(OBSERVED FACT | RULE-BASED FINDING |\nSYNTHESIS | COUNTERFACTUAL)"]
    ES --> RE["Replay Engine\n(Chronological Playback +\nCounterfactual & L2 Book)"]
    EL --> DR["Dashboard & Reports\n(React Console, PDF/JSON Reports,\nPattern Intelligence)"]
    RE --> DR
```

---

## 2. Pipeline Stages

1. **Webhook Ingestion (`app/routers/traces.py`, `app/routers/adapters.py`)**:
   - Validates incoming payloads with Pydantic v2.
   - `sanitize_payload()` redacts sensitive keys (`api_key`, `api_secret`, `authorization`, `signature`, `token`, `passphrase`) to `"[REDACTED_SENSITIVE]"` before persistence.
   - Computes canonical SHA-256 `payload_hash` and enforces idempotency on `event_id`.
2. **Event Storage (`app/models.py`, `app/database.py`)**:
   - Local SQLite database (`backend/data/traceforge.db`) with 11 relational tables: `traces`, `execution_events`, `webhook_deliveries`, `simulated_orders`, `incidents`, `investigation_results`, `evidence_references`, `replay_sessions`, `reports`, `pattern_records`, and `app_settings`.
   - Non-destructive startup schema checks ensure existing SQLite files upgrade cleanly.
3. **Trace Correlation (`app/services/correlation.py`)**:
   - Binds events under `trc_delta_*` via explicit `trace_id`, `order_id`, `signal_id`, `client_order_id`, or matching SHA-256 hash within 180 seconds for the same `(bot_id, instrument)`.
   - Automatically assigns `retry-branch-1` for duplicate webhook deliveries and secondary order submissions.
4. **Investigation Engine & Evidence Layer (`app/services/investigator.py`)**:
   - Runs deterministic rules across duplicate execution, auth drift, rate limits (HTTP 429), slippage (bps), partial fills, delayed acknowledgements, signal schema errors, and missing telemetry (`UNKNOWN`).
   - Outputs explainable `evidence_strength` (`STRONG_CORROBORATED`, `MODERATE_SINGLE_SIGNAL`, `WEAK_INSUFFICIENT`) with satisfied rule criteria, `alternative_explanations`, and `missing_evidence`.
5. **Replay Engine (`app/services/replay.py`, `app/services/simulator.py`)**:
   - Deterministic step-by-step playback and counterfactual evaluation (e.g., `30s` idempotency window suppressing duplicate orders) plus synthetic L2 order-book fixtures.
6. **Dashboard & Reports (`frontend/src/`, `app/services/reports.py`)**:
   - React + TypeScript + Tailwind CSS console with Recharts visualizations, split-pane Investigations Console, branching Timeline Explorer, Replay & Scenario Lab, Pattern Intelligence, and binary PDF/JSON/HTML report export.
