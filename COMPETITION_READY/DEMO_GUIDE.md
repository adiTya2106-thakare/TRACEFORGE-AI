# TRACEFORGE AI — Competition Demonstration Guide (12 Stages)

**Product Title:** TRACEFORGE AI — The Black Box Intelligence System for Algo Trading  
**Design Identity:** Forensic Intelligence Studio (`#F4F1E8` Warm Ivory / `#243D32` Forest Green / `#D8F36A` Electric Lime / `#B85436` Burnt Copper)  
**Selected AlgoHub Features:** Trading Bot (TradingView webhooks) & APIs (REST + WebSocket)  
**Safety Guarantee:** Strictly Read-Only Diagnostic Layer · Zero live order placement.

---

## Live 5-Minute Walkthrough Sequence (`/app/demo`)

Open `http://127.0.0.1:5173/` or click **Launch Judge Demo** (`/app/demo`):

1. **Product Landing Page (`/`)**: Introduce *"Every trade has a story. Trace it."* Show the interactive SVG signal reconstruction fork and the six forensic modules.
2. **Intelligence Overview (`/app`)**: Show SQLite-backed KPIs, clickable charts, and the featured Phantom Double-Execution dossier. Click **Load Demo Scenarios** (idempotent loading).
3. **Integrations Centre (`/app/integrations`)**: Show all 7 live panels (`Delta Exchange India Public REST`, `Delta Exchange India Public WebSocket`, `TradingView Webhook Receiver`, `Gemini AI`, `SQLite`, `App Live Event WS`, `Delta India Testnet`).
4. **Live Market Intelligence (`/app/markets`)**: Click **Test Delta Connection** to show real public REST + WebSocket prices, spreads, L2 depth, and recent trades from Delta Exchange India (`api.india.delta.exchange` & `socket.india.delta.exchange`). Mention **Simulate Offline Mode** fallback for unreliable conference Wi-Fi.
5. **TradingView Webhook Integration (`/app/integrations`)**: Copy the JSON alert template and click **Send Local Test Alert** (strictly tagged `local_test` vs `external_webhook`) to create a real trace in SQLite.
6. **Phantom Double-Execution Dossier (`/app/investigations/trc_delta_phantom01`)**: Show Intended `2 BTC-PERP` vs Observed `4 BTC-PERP` exposure, identical SHA-256 hashes (`evt_ph_03`, `evt_ph_10`), and click interactive evidence items to highlight the matching stored event.
7. **Signature Execution Reconstruction Graph (`/app/timeline/trc_delta_phantom01`)**: Inspect the Burnt Copper retry branch diverging from the verified Forest Green execution spine; zoom and select the delayed `EXCHANGE_ACK` deviation node.
8. **Evidence-Grounded Gemini Explanation**: Click **Re-run Investigator** on `/app/investigations/trc_delta_phantom01` to run live Gemini synthesis (`gemini-3.5-flash-lite`) strictly referencing stored event IDs.
9. **Deterministic Counterfactual Replay (`/app/replay/trc_delta_phantom01`)**: Step forward through playback comparing Observed (`4 BTC`, 2 orders) against Simulated Counterfactual (`2 BTC`, 1 order prevented excess `+2 BTC`) alongside the simulated L2 book.
10. **Interactive Scenario Lab (`/app/scenario-lab`)**: Run a retry simulation with `Idempotency Enabled` OFF vs ON to prove the backend dynamically eliminates duplicate orders.
11. **Recurring Pattern Intelligence (`/app/patterns`)**: Click detected cross-trace patterns to jump directly to affected traces.
12. **Forensic Report Centre (`/app/reports/trc_delta_phantom01`)**: Preview and download the audit-ready **PDF**, **JSON**, or printable **HTML** report.
