# TRACEFORGE AI — The Black Box Execution Intelligence System for Algorithmic Trading

**Tagline:** *Every trade has a story. Trace it.*  
**Competition:** Delta Exchange × Techfest IIT Bombay Hackathon (AlgoHub Focus: **Trading Bot** & **APIs**)

---

## Live Links & Repository
- **Live Web App (Open Here — Public):** [https://traceforge-ai-one.vercel.app/](https://traceforge-ai-one.vercel.app/)
- **Live API & Swagger Docs (Render):** [https://traceforge-ai-api.onrender.com/docs](https://traceforge-ai-api.onrender.com/docs)
- **TradingView Webhook Endpoint:** `https://traceforge-ai-api.onrender.com/api/webhooks/tradingview`
- **GitHub Repository:** [https://github.com/adiTya2106-thakare/TRACEFORGE-AI](https://github.com/adiTya2106-thakare/TRACEFORGE-AI)

---

## 1. Problem & Core User Journey (Phantom Double-Execution + Live Pre-Trade Guard)
Algorithmic traders on Delta Exchange AlgoHub connect TradingView webhooks and automated bots to exchange APIs. When something fails—a retry webhook firing after gateway latency, an expired HMAC signature, an HTTP `429` rate limit, or thin-book slippage—logs are fragmented across systems.

TRACEFORGE AI sits between trading signals and exchange execution to solve this in two ways:
1. **Real-Time Pre-Trade Signal Guard (`/app/guard`):** Sweeps **live Delta Exchange India L2 orderbook** depth (`api.india.delta.exchange`), verifies SHA-256 webhook idempotency, and actively decides **`ALLOW`**, **`RESIZE / HEDGE`**, or **`BLOCK`**—with live **Google Gemini (`gemini-3.5-flash-lite`)** rationale and one-click trace inspection.
2. **Post-Trade Forensic Reconstruction:** Correlates every event into a unified `trc_delta_*` trace, renders branching causal SVG timelines (`/app/timeline/:id`), separates deterministic rules from evidence-grounded Gemini explanations (`/app/investigations/:id`), runs counterfactual deduplication replays (`/app/replay/:id`), aggregates recurring failures (`/app/patterns`), and exports audit-ready **PDF/JSON/HTML** reports (`/app/reports`).

---

## 2. Value for Delta Exchange (Business Case)
Computed dynamically inside `/app` Overview (`GET /api/dashboard/delta-value`) from live traces + real Delta BTCUSD mark price:
- **Higher AlgoHub Trader Retention:** Prevents silent webhook retry blow-ups (e.g. `2 BTC-PERP` intended becoming `4 BTC-PERP` observed—`+2 BTC` excess notional flagged/blocked) before novice TradingView/API users churn.
- **Higher Sustained Volume & Fee Revenue:** Resizing oversized orders to match live L2 book depth preserves capital across volatile sessions so bots keep trading longer.
- **Faster Onboarding & Lower Support Overhead:** Instant diagnosis of HMAC timestamp drift (`AUTH`), HTTP `429` throttles, and webhook retries eliminates manual log hunting.

---

## 3. Real Delta Exchange, TradingView & Gemini Integration
- **Delta Public REST & Live WebSocket:** Real `BTCUSD` / `ETHUSD` / `SOLUSD` tickers, L2 depth, candles, and trades via `https://api.india.delta.exchange` and `wss://socket.india.delta.exchange`.
- **Signed Delta v2 API Key Connector (`/app/guard`):** Supports free read-only Delta API keys (`HMAC-SHA256` on `GET /v2/wallet/balances`, `/v2/positions/margined`, `/v2/orders`, `/v2/fills` AlgoHub Trade History) to sync real account orders into Unified Execution Traces without storing keys or executing real-money trades.
- **Gemini AI + Deterministic Fallback:** Server-side `GEMINI_API_KEY` (protected by `GeminiQuotaGuard` & rate limits) generates live explanations strictly from observed JSON telemetry, falling back cleanly offline.

---

## 4. Quick Local Run (Offline-Ready Backup) & Tech Stack
- **Stack:** React 18, TypeScript, Vite, Tailwind CSS, Recharts, FastAPI, SQLAlchemy (PostgreSQL on Render / SQLite locally), ReportLab, Google GenAI SDK.
- **Windows One-Click Launch:** Run `START_TRACEFORGE.bat`, then open **`http://127.0.0.1:5173/`**.
- **Manual Launch:**
  - Backend: `cd backend && .venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000`
  - Frontend: `cd frontend && npm run dev -- --host 127.0.0.1 --port 5173`
- **Verified Tests:** Backend Pytest (`pytest backend/tests -v`), Frontend Vitest (`npm test`), Vite build (`npm run build`), and Playwright headless browser E2E checks pass cleanly.
