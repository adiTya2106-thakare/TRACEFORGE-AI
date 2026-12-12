# TRACEFORGE AI — System Architecture

## 1. Architectural Overview

TRACEFORGE AI is designed as a modular monolithic application combining a Python/FastAPI analytical backend, a local SQLite forensic datastore, and a React/TypeScript institutional observability interface.

```mermaid
flowchart LR
    TV["Simulated TradingView / Webhook Stream"] -->|"POST /api/traces/ingest"| SAN["Payload Sanitizer & SHA-256 Hasher"]
    SAN --> COR["Deterministic Correlation Engine"]
    COR --> DB[("SQLite Forensics DB\n(Traces, Events, Incidents,\nInvestigations, Replays,\nReports, Patterns)")]
    DB --> TL["Timeline Reconstructor"]
    DB --> INV["Rule-Based + Evidence-Grounded\nRoot-Cause Investigator"]
    DB --> RPL["Deterministic Replay &\nCounterfactual Simulator"]
    DB --> PAT["Recurring Pattern Aggregator"]
    INV --> RPT["Forensic Report Generator\n(JSON & Print HTML)"]
    TL --> API["FastAPI REST API (/api/*)"]
    INV --> API
    RPL --> API
    PAT --> API
    RPT --> API
    API --> UI["React + TypeScript + Tailwind\nObservability Console"]
```

---

## 2. Data Flow

1. **Ingestion & Redaction (`app/services/correlation.py`)**:
   - Incoming events pass through `sanitize_payload()`, recursively replacing any sensitive keys (`authorization`, `api_key`, `api_secret`, `signature`, `token`, etc.) with `"[REDACTED_SENSITIVE]"`.
   - A deterministic SHA-256 hash (`compute_payload_hash()`) is computed over canonical sorted JSON.
   - Idempotent ingestion checks `event_id` so repeated ingestion calls never duplicate event rows.
2. **Trace Correlation**:
   - Events are bound to an existing `trc_delta_<id>` trace using:
     1. Explicit `trace_id` match
     2. Existing `order_id`, `correlation_info.signal_id`, or `correlation_info.client_order_id`
     3. Matching `payload_hash` for webhook/signal events within a 180-second window for the same `bot_id` and `instrument`
   - Otherwise, a new unified `Trace` is created.
3. **Timeline Reconstruction (`app/services/timeline.py`)**:
   - Events are sorted chronologically by `(event_timestamp, sequence_index)`.
   - Stored timestamp precision is preserved and marked `[SIMULATED]` when synthetic.
   - Out-of-order ingestion timestamps, missing lifecycle stages, and elevated latency gaps (`>= 2000 ms`) generate explicit `TimelineWarning` objects rather than silently fabricating data.
4. **Root-Cause Investigation (`app/services/investigator.py`)**:
   - Evaluates deterministic rules over webhook hashes, order counts, `AUTH_CHECK`, `RATE_LIMIT_CHECK`, `EXCHANGE_ACK` latency, `ORDER_PARTIALLY_FILLED`, and `PAYLOAD_VALIDATED`.
   - Separates findings into four strict categories:
     - `OBSERVED FACT`
     - `RULE-BASED FINDING`
     - `AI-GENERATED EXPLANATION` (strictly grounded in the structured facts & rules without inventing IDs, timestamps, or external facts)
     - `SIMULATED COUNTERFACTUAL`
5. **Replay, Patterns & Reports**:
   - `app/services/replay.py` builds step-by-step original vs counterfactual comparisons and synthetic Level-2 order-book snapshots.
   - `app/services/patterns.py` aggregates recurring anomalies across stored traces and notes dataset adequacy limits.
   - `app/services/reports.py` compiles JSON and print-friendly HTML forensic reports.

---

## 3. Database Schema (SQLite)

| Table | Purpose | Key Columns |
| :--- | :--- | :--- |
| `traces` | Unified execution identity | `trace_id` (unique), `bot_id`, `instrument`, `expected_qty`, `observed_qty`, `execution_result`, `status` |
| `execution_events` | Individual correlated lifecycle events | `event_id` (unique), `trace_id` (FK), `event_type`, `sequence_index`, `order_id`, `event_timestamp`, `payload_hash`, `sanitized_payload` |
| `incidents` | Detected abnormal execution incidents | `incident_id` (unique), `trace_id` (FK), `category`, `severity`, `status`, `is_featured` |
| `investigation_results` | Structured root-cause diagnosis | `investigation_id`, `trace_id` (FK), `fault_domain`, `deviation_event_id`, `evidence_items`, `confidence_score`, `human_review_status` |
| `replay_sessions` | Original vs counterfactual replay & L2 book | `session_id`, `trace_id` (FK), `original_events_snapshot`, `counterfactual_events`, `simulated_orderbook`, `outcome_comparison` |
| `reports` | Audit-ready forensic reports | `report_id`, `trace_id` (FK), `report_payload`, `human_review_status` |
| `pattern_records` | Cross-trace recurring pattern summary | `pattern_id`, `pattern_type`, `affected_trace_count`, `affected_trace_ids`, `affected_bot_ids` |

---

## 4. Safety & Read-Only Model

Defined in `app/config.py` (`SAFETY_POLICY`):
- `read_only_mode = True`
- `can_place_real_orders = False`
- `can_modify_positions = False`
- `can_cancel_orders = False`
- `can_access_real_exchange = False`
- `can_auto_modify_bot_config = False`
- `requires_human_approval_for_changes = True`
