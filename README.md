# TRACEFORGE AI

**The Black Box Execution Intelligence System for Algorithmic Trading**  
*Every trade has a story. Trace it.*

Built for the **Delta Exchange Algo Trading Innovation Challenge — Techfest, IIT Bombay** (AlgoHub modules: **Trading Bot** & **APIs**).

> **Strict Read-Only Forensic Layer:** TRACEFORGE AI connects to public market feeds and analyzes execution telemetry. It **never** places live orders, modifies positions, cancels exchange orders, or stores private exchange trading keys. All order execution traces and counterfactuals are simulated or logged diagnostic records.

---

## Live Deployment & Repository Links

- **GitHub Repository:** `https://github.com/adiTya2106-thakare/TRACEFORGE-AI` *(Private)*
- **Public Frontend (Vercel):** `https://traceforge-ai-one.vercel.app`
- **Public Backend API & Swagger UI (Render):** `https://traceforge-ai-api.onrender.com` · `https://traceforge-ai-api.onrender.com/docs`
- **Public TradingView Webhook URL:** `https://traceforge-ai-api.onrender.com/api/webhooks/tradingview`
- **Local Development URLs:** `http://127.0.0.1:5173/` (Studio UI) · `http://127.0.0.1:8000/docs` (Swagger API)

---

## The Problem & Solution

When an automated TradingView strategy executes through a trading bot and exchange APIs, failures and exposure anomalies span separate systems:

- **Silent Retry Double-Execution ("Phantom Double-Execution"):** HTTP gateway latency causes a webhook sender timeout and retry; without idempotency deduplication, two orders fill (`2 BTC-PERP` intended becomes `4 BTC-PERP` observed).
- **Fragmented Logs:** Webhook receipts, HMAC authentication failures, HTTP `429` rate limits, partial fills, and order acknowledgements lack unified correlation.
- **Unexplained Behavior:** Traders see duplicate positions or missed entries without evidence-backed diagnosis or counterfactual proof.

**TRACEFORGE AI** binds every execution lifecycle under a deterministic `trc_delta_*` trace ID, reconstructs branching execution DAG timelines, applies deterministic root-cause rules + evidence-constrained Gemini AI explanations, simulates counterfactual outcomes, and exports audit-ready forensic PDF/JSON/HTML dossiers.

---

## Six Core Forensic Modules

1. **Unified Execution Trace (`/app/traces`, `/app/traces/:id`):** Deterministic trace/event correlation, SHA-256 payload fingerprinting, and secret redaction.
2. **Interactive Execution Reconstruction Graph (`/app/timeline/:id`):** Branching causal SVG DAG highlighting normal flows (Forest Green), anomalies/duplicate forks (Burnt Copper), selected nodes (Electric Lime), timestamp precision flags, and latency gaps.
3. **Evidence-Grounded AI Investigator (`/app/investigations`, `/app/investigations/:id`):** Strictly separates `OBSERVED FACT`, `RULE-BASED FINDING`, `AI-GENERATED EXPLANATION` (Google Gemini SDK), and `SIMULATED COUNTERFACTUAL` with interactive event linking and deterministic fallback.
4. **Forensic Report Centre (`/app/reports`, `/app/reports/:id`):** Generates downloadable PDF, JSON, and print-ready HTML incident reports.
5. **Deterministic Replay & Scenario Laboratory (`/app/replay`, `/app/scenario-lab`):** Step-by-step playback comparing observed execution against counterfactual deduplication policies alongside synthetic L2 order-book context, plus live parameterized scenario simulation.
6. **Recurring Pattern Intelligence (`/app/patterns`):** Computes repeat webhook retries, auth failures, rate-limit spikes, and per-bot reliability directly from database rows.

---

## System Architecture

```mermaid
flowchart LR
    TV["TradingView Alert / Webhook"] --> WH["FastAPI Webhook Receiver<br/>/api/webhooks/tradingview"]
    DE["Delta Exchange India<br/>Public REST & WSS"] --> DM["Market Telemetry Service<br/>& Stale Detection"]
    SIM["Scenario Lab &<br/>Demo Seeder"] --> COR["Deterministic Correlation<br/>& SHA-256 Fingerprinting"]
    WH --> COR
    COR --> DB[("PostgreSQL (Render)<br/>SQLite (Local)")]
    DM --> DB
    DB --> INV["Rule Engine +<br/>Evidence-Constrained Gemini AI"]
    INV --> DB
    DB --> REP["Replay Engine, Patterns<br/>& PDF/JSON/HTML Reports"]
    DB --> WS["Live /ws/events Stream"]
    WS --> UI["React + TypeScript Studio<br/>(Vercel / Vite)"]
    REP --> UI
    DM --> UI
```

---

## External Integrations & Verified Behavior

### Delta Exchange India (`api.india.delta.exchange` & `socket.india.delta.exchange`)
- **Public REST:** `/v2/tickers/{symbol}`, `/v2/l2orderbook/{symbol}`, `/v2/trades/{symbol}`, `/v2/history/candles`, `/v2/products` (`200 OK`).
- **Public WebSocket:** Empirical testing showed `wss://public-socket.india.delta.exchange` rejects `v2/ticker` subscriptions (`"subscription forbidden on this invalid channel"`), while **`wss://socket.india.delta.exchange`** streams `enable_heartbeat`, `v2/ticker`, `l2_orderbook`, and `all_trades` live.
- **Testnet Check:** Official India Testnet public ticker (`https://cdn-ind.testnet.deltaex.org/v2/tickers/BTCUSD`) is reachable (`200 OK`); authenticated testnet order placement is intentionally disabled to preserve strict read-only safety.
- **Offline Fallback:** `/app/markets` persists real snapshots so recorded snapshots can be inspected if venue connectivity drops (explicitly marked *NOT LIVE*).

### TradingView Webhooks (`POST /api/webhooks/tradingview`)
- Accepts `application/json` or `text/plain` JSON (64 KB payload cap), supports optional shared secret verification (`X-Webhook-Secret` header or JSON `passphrase`), and distinguishes `external_webhook` deliveries from `local_test` triggers (`/api/webhooks/tradingview/test`).

### Gemini AI Integration (`gemini-3.5-flash-lite`)
- Key (`GEMINI_API_KEY`) is read server-side from `backend/.env` locally or hosting environment variables in production — **never** stored in Git, frontend bundles, logs, or API responses.
- Protected in production via `GeminiQuotaGuard` (configurable per-minute and daily call caps) with automatic `DETERMINISTIC_FALLBACK` when unavailable or quota-limited.

---

## Screenshots (Forensic Intelligence Studio)

| Editorial Landing (`/`) | Intelligence Overview (`/app`) |
| :---: | :---: |
| ![Landing](COMPETITION_READY/screenshots/01_landing_page.png) | ![Overview](COMPETITION_READY/screenshots/02_overview_studio.png) |

| Live Delta Markets (`/app/markets`) | Execution Graph (`/app/timeline/:id`) |
| :---: | :---: |
| ![Markets](COMPETITION_READY/screenshots/03_live_markets.png) | ![Graph](COMPETITION_READY/screenshots/06_execution_graph.png) |

| Forensic Investigation (`/app/investigations/:id`) | Integrations & TradingView (`/app/integrations`) |
| :---: | :---: |
| ![Investigation](COMPETITION_READY/screenshots/05_investigation_detail.png) | ![Integrations](COMPETITION_READY/screenshots/10_integrations_tradingview.png) |

---

## Technology Stack

- **Backend:** Python 3.11+, FastAPI, SQLAlchemy 2.x, Pydantic v2, Uvicorn, Google GenAI SDK, ReportLab, WebSockets, HTTPX, Pytest
- **Database:** SQLite (`backend/data/traceforge.db` local) · PostgreSQL (`DATABASE_URL` via `psycopg2-binary` in production)
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, React Router v6, Recharts, Lucide React, `@fontsource` (`Space Grotesk`, `Manrope`, `IBM Plex Mono`), Vitest, Playwright

---

## Local Setup & Quick Launch (Windows)

Double-click or run:
```bat
START_TRACEFORGE.bat
```
Or start manually:
```powershell
# 1. Backend
cd backend
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
copy .env.example .env   # Add GEMINI_API_KEY in backend\.env (optional; falls back deterministically)
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# 2. Frontend (separate terminal)
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

---

## Production Deployment Architecture (Vercel + Render)

- **Frontend (`frontend/vercel.json`, `frontend/.env.example`):** Deployed as a Vite React SPA on Vercel with SPA refresh rewrites and security headers. Set `VITE_API_BASE_URL` and `VITE_WS_URL` pointing to the Render backend.
- **Backend (`render.yaml`):** Deployed on Render Python Web Service (`uvicorn app.main:app --host 0.0.0.0 --port $PORT`) connected to Render PostgreSQL (`DATABASE_URL`), `PUBLIC_DEMO_MODE=true`, generated `ADMIN_API_TOKEN`, rate limiting (`PUBLIC_RATE_LIMIT_RPM=30`), and `GeminiQuotaGuard`.
- **Free-Tier Considerations:** Render's Free Web Service spins down after ~15 minutes of inactivity (causing ~30–50s cold start on first request), and Render's Free PostgreSQL instance retains data persistently across deploys/restarts for its free retention window (30 days on Render Free tier). Local SQLite (`START_TRACEFORGE.bat`) remains a complete offline backup for live demonstrations.

---

## Automated Test Results

- **Backend Pytest:** `backend\.venv\Scripts\python.exe -m pytest backend\tests -v` — covers correlation, duplicate detection, Gemini synthesis/fallback, Delta REST/WS, TradingView webhook auth, Replay/Reports/Patterns, PostgreSQL dialect migration, and public security rate/admin guards.
- **Frontend Vitest & Production Build:** `cd frontend && npm test && npm run build` — verified cleanly (`7 passed`, `tsc -b && vite build` clean).
- **Playwright End-to-End:** `backend\.venv\Scripts\python.exe backend\scripts\e2e_playwright.py` — desktop (`1440x900`) & mobile (`390x844`), zero console/page/API errors, PDF binary download verified.

Full test logs and documentation are maintained inside [`COMPETITION_READY/`](COMPETITION_READY/README.md).

---

## Known Limitations

- Simulated order executions (`ord_sim_*`) demonstrate integration risks and are never live exchange trades.
- External TradingView alert delivery requires an active public HTTPS endpoint (`POST /api/webhooks/tradingview`); localhost environments rely on `local_test` alerts or an HTTPS reverse proxy/tunnel.
- TRACEFORGE AI makes no claim of official endorsement by Delta Exchange or TradingView.
