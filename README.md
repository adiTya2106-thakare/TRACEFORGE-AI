# TRACEFORGE AI

### The Black Box Execution Intelligence System for Algorithmic Trading

> **Tagline:** Every signal has a story. Every execution has evidence. Every failure has an explanation.

TRACEFORGE AI is an AI-assisted, read-only execution observability and incident-forensics platform designed for algorithmic Futures & Options traders using TradingView webhooks and programmatic exchange APIs (built as a prototype for the **Techfest 2026–27 Delta Exchange Algo Trading Innovation Challenge**).

Instead of digging through fragmented TradingView alerts, webhook gateway logs, authentication errors, rate-limit events, and exchange fills, TRACEFORGE AI binds every correlated event into a unified execution trace (`trc_delta_<id>`), reconstructs an exact chronological timeline, runs deterministic + evidence-grounded root-cause investigation, provides a side-by-side counterfactual replay laboratory, aggregates recurring cross-bot patterns, and exports audit-ready forensic reports.

---

## Core Product Modules

1. **Unified Execution Trace (`trc_delta_*`)** — Deterministic correlation across `signal_id`, `client_order_id`, `order_id`, and matching SHA-256 payload digests with idempotent ingestion and automatic credential redaction.
2. **Execution Timeline Reconstruction** — Chronological event stream with inter-event deltas (`+ms`), stored precision preservation, out-of-order/missing-event warnings, and automatic first-deviation highlighting.
3. **AI Root-Cause Investigator** — Evidence-grounded fault classification across `DUPLICATE_EXECUTION`, `AUTH`, `EXCHANGE`, `NETWORK`, `LIQUIDITY`, `SIGNAL`, `NO_INCIDENT`, and `UNKNOWN`, strictly separating `OBSERVED FACT`, `RULE-BASED FINDING`, `AI-GENERATED EXPLANATION`, and `SIMULATED COUNTERFACTUAL`.
4. **Evidence-Backed Report Generator** — Forensic reports with expected vs actual outcomes, chronological event tables, SHA-256 hash comparisons, confidence explanations, JSON download, and print-friendly HTML/PDF export.
5. **Deterministic Replay Engine** — Interactive playback (Play, Pause, Resume, Reset, Step +1, Speed `0.5x–4x`) comparing original execution against counterfactual safeguards alongside a simulated Level-2 order-book snapshot.
6. **Recurring Pattern Intelligence** — Cross-trace aggregation of repeated webhook retries, duplicate order submissions, auth drift, HTTP 429 rate-limit hits, delayed acknowledgements, and partial fills.

---

## Signature Demo: Phantom Double-Execution

- **Expected:** `BUY 2 BTC-PERP` (1 order)
- **Observed:** Simulated acknowledgement latency (`2,600 ms`) causes the TradingView webhook sender to time out and retry an equivalent payload (identical SHA-256 digest). Without idempotency deduplication, the bot submits two orders (`ord_sim_btc_101`, `ord_sim_btc_102`), producing `4 BTC-PERP` total exposure.
- **Counterfactual Replay:** Demonstrates how a 30-second idempotency window keyed on payload hash suppresses the duplicate retry and keeps exposure at `2 BTC-PERP`.

---

## Tech Stack

- **Backend:** Python, FastAPI, SQLAlchemy 2.x, Pydantic v2, SQLite, Uvicorn, Pytest
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide React, Axios

---

## Installation & Setup (Windows PowerShell)

### 1. Backend Setup

```powershell
cd "c:\Users\DELL\Downloads\TRACEFORGE AI"
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install --upgrade pip
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

Start the FastAPI backend:

```powershell
cd "c:\Users\DELL\Downloads\TRACEFORGE AI\backend"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 2. Frontend Setup

Open a second PowerShell terminal:

```powershell
cd "c:\Users\DELL\Downloads\TRACEFORGE AI\frontend"
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

---

## Local URLs

- **Web Application (Frontend):** http://127.0.0.1:5173
- **Backend API Base:** http://127.0.0.1:8000/api
- **Interactive Swagger API Docs:** http://127.0.0.1:8000/docs

---

## Running Automated Tests

Run the full backend `pytest` suite:

```powershell
cd "c:\Users\DELL\Downloads\TRACEFORGE AI"
backend\.venv\Scripts\python.exe -m pytest backend\tests -v
```

Run frontend TypeScript check and Vite production bundle:

```powershell
cd "c:\Users\DELL\Downloads\TRACEFORGE AI\frontend"
npm run build
```

---

## Safety & Read-Only Posture

TRACEFORGE AI is strictly **read-only diagnostic software** in this prototype:
- Never places real trades, modifies positions, or cancels orders.
- Never connects to live exchange accounts or stores API secrets.
- Automatically redacts sensitive payload keys (`api_key`, `api_secret`, `authorization`, `signature`, `token`, etc.) prior to storage.
- All configuration recommendations are advisory and require explicit human review/approval.
