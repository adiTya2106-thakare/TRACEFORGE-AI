# TRACEFORGE AI — Automated Test Results

All tests listed below were actually executed in this workspace after code changes.

---

## 1. Backend Test Suite (`pytest`)

Command:
```powershell
backend\.venv\Scripts\python.exe -m pytest backend\tests -v
```

Result: **12 passed, 0 failed** (24.89s)

| Test | Coverage | Outcome |
| :--- | :--- | :--- |
| `test_gemini_synthesis_success_and_error_fallback` | Official Google Gemini SDK adapter, evidence grounding, key non-exposure, error/missing-key deterministic fallback | PASSED |
| `test_tradingview_webhook_endpoint_and_health_secret_safety` | `POST /api/webhooks/tradingview` duplicate correlation & zero secret exposure in `/api/health` | PASSED |
| `test_websocket_event_stream_receives_connected_and_ping_pong` | `WS /ws/events` live connection & heartbeat | PASSED |
| `test_health_endpoint` | `/api/health` & read-only `SAFETY_POLICY` | PASSED |
| `test_demo_load_and_reset` | Idempotent demo loading (9 traces) + reset + reload | PASSED |
| `test_ingest_creates_trace_sanitizes_secrets_and_correlates_duplicate_webhook` | Trace creation, `event_id` idempotency, SHA-256 webhook correlation, secret redaction | PASSED |
| `test_replay_patterns_and_reports` | Replay counterfactual, L2 thin book, pattern aggregation, JSON/HTML/PDF binary export, human-review propagation | PASSED |
| `test_custom_simulation_idempotency_toggle_and_validation` | Scenario Lab `idempotency=False` (`DOUBLE_EXECUTED`) vs `True` (`SUCCESS`), HTTP 422 validation | PASSED |
| `test_slippage_scenario_and_settings_and_adapters` | Slippage fault detection, persistent `PUT /api/settings`, TradingView adapter ingestion | PASSED |
| `test_all_six_scenarios_investigated_accurately` | Deterministic classification & deviation points across scenarios | PASSED |
| `test_timeline_detects_out_of_order_timestamps_without_fabricating` | `OUT_OF_ORDER_TIMESTAMP`, `MISSING_EXPECTED_EVENT`, `MISSING_TERMINAL_OUTCOME` warnings | PASSED |
| `test_traces_filter_sort_pagination_and_incidents` | Trace pagination, filters, search, incident detail, 404 handling | PASSED |

---

## 2. Frontend Component Tests (`vitest` + Testing Library) & Production Build

Commands:
```powershell
cd frontend
npm test
npm run build
```

Result: **5 passed, 0 failed** | **`tsc -b && vite build` exited with code 0**

- Immediate investigation detail update on incident-card click (`InvestigationsPage`)
- Traces table rendering, search input, and filter controls (`TracesPage`)
- Timeline branching path rendering (`2 Branching Paths` + `DEVIATION POINT`) & API error state (`TimelineExplorerPage`, `InvestigationsPage`)
- Replay playback controls & `Step +1` progression (`ReplayLabPage`)
- Report PDF & JSON export download links (`ReportsPage`)

---

## 3. End-to-End Browser Acceptance Test (Playwright + Headless Microsoft Edge)

Command:
```powershell
backend\.venv\Scripts\python.exe backend\scripts\e2e_playwright.py
```

Result: **`status: "PASSED"`** | **`console_errors: []`** | **`page_errors: []`** | **`failed_api_requests: []`**

Verified live flows in headless Microsoft Edge (`1440x900` desktop & `390x844` mobile):
1. Overview dashboard + live Backend (`API OK`), Database (`DB OK`), WebSocket (`WS Live`), and AI Engine status indicators + idempotent demo load
2. Forensic Investigation console + evidence separation + instant incident-card switching
3. Unified Trace detail displaying both simulated order IDs (`ord_sim_btc_101`, `ord_sim_btc_102`) & webhook deliveries
4. Execution Timeline with `2 Branching Paths` visual diagram & deviation point
5. Replay Lab playback controls, counterfactual comparison (`30s` idempotency), and synthetic L2 order book
6. Forensic report viewer + real PDF download (`trc_delta_phantom01_report.pdf`)
7. Pattern Intelligence cross-trace aggregation
8. Custom Scenario Lab simulation (`trc_delta_sim_0aca6411`): dynamic investigation (`DUPLICATE EXECUTION`), real PDF download, and browser refresh persistence
9. Settings, read-only guardrails & live `POST /api/webhooks/tradingview` ingestion
10. Mobile responsive viewport (`390x844`) incident selection
