# TRACEFORGE AI — Live Judge Presentation Script (3–5 Minutes)

**Open in Browser:**
- **Live Public Website (Vercel):** **`https://traceforge-ai-one.vercel.app/`**
- **Local Backup (Offline-Ready):** **`http://127.0.0.1:5173/`**

---

## Step-by-Step What to Open, Click & Say

### 1. Product Identity & Problem (`/` — 20s)
- **Open:** `/` (Landing Page).
- **Point out:** Tagline *"Every trade has a story. Trace it."* + animated **Signal → Timeout Ack → Retry Fork (2 BTC → 4 BTC)** SVG preview.
- **Say:** *"TRACEFORGE AI is a black-box forensic flight recorder for Trading Bot & APIs. It never places real orders—it explains why automated executions behaved unexpectedly using verifiable evidence."*
- **Click:** **Launch Intelligence Studio** (`/app`).

### 2. Intelligence Studio Overview & Demo Loading (`/app` — 25s)
- **Point out:** SQLite-backed KPI cards (`Total Traces`, `Duplicate Alerts`, `Auth Failures`, `Rate-Limit Events`) + live top-bar status chips (`SQLite`, `Delta WS Live`, `Gemini Ready`).
- **Click:** **Load Demo Scenarios** (idempotent) → click **Open Forensic Investigation** on the featured **Phantom Double-Execution** dossier.

### 3. Phantom Double-Execution & Gemini AI Investigation (`/app/investigations/trc_delta_phantom01` — 45s)
- **Show:** Intended (`BUY 2 BTC-PERP`) vs Observed (`4 BTC-PERP` across `ord_sim_btc_101` & `ord_sim_btc_102`).
- **Click:** Any item in **Interactive Forensic Evidence** to highlight the linked raw stored event (`evt_ph_10`, matching SHA-256 hash).
- **Show:** Strict separation between `RULE-BASED FINDING` and `AI-GENERATED EXPLANATION` (Gemini `gemini-3.5-flash-lite` grounded only in stored event IDs; deterministic fallback if rate-limited/offline).
- **Click:** **Re-run Investigator** (if online) → then click **View Timeline** (`/app/timeline/trc_delta_phantom01`).

### 4. Interactive Execution Reconstruction Graph (`/app/timeline/trc_delta_phantom01` — 30s)
- **Show:** Forest Green primary path vs **Burnt Copper** retry branch fork splitting from `WEBHOOK_RECEIVED`, plus `[ELEVATED_LATENCY_GAP]` banner.
- **Click:** Node `#9 EXCHANGE_ACK` (`DELAYED`) or `#10 WEBHOOK_RECEIVED` (`DUPLICATE`) to inspect exact UTC timestamp, precision, and sanitized JSON.
- **Click:** **Replay** (`/app/replay/trc_delta_phantom01`).

### 5. Counterfactual Replay & Scenario Lab (`/app/replay/trc_delta_phantom01` → `/app/scenario-lab` — 45s)
- **In Replay Lab:** Click **Step Forward** (or **Play Replay**) → point out **Observed (`4` units, `2` orders)** vs **Simulated Counterfactual (`2` units, `1` order — `+2` excess exposure prevented)** + Simulated L2 Order Book.
- **In Scenario Lab (`/app/scenario-lab`):** Keep 2 webhook deliveries, toggle **Idempotency Enabled ON**, click **Run Simulation** → click **Open Investigation** to show dynamic AI + rule classification on a brand-new trace.

### 6. Real Delta Market Context, TradingView & PDF Report (45s)
- **Open `/app/markets`:** Click **Test Delta Connection** to prove real public REST & WebSocket prices (`BTCUSD`/`ETHUSD`) from Delta Exchange India. *(If venue Wi-Fi drops, click **Simulate Offline Mode** to show persisted recorded fallback explicitly labeled NOT LIVE.)*
- **Open `/app/integrations`:** Show the TradingView JSON alert schema and click **Send Local Test Alert** (`local_test`).
- **Open `/app/patterns`:** Click a recurring pattern to inspect affected traces.
- **Open `/app/reports/trc_delta_phantom01`:** Click **Download PDF** to download the complete audit-ready forensic dossier.

---

## Reliable Offline Backup (`START_TRACEFORGE.bat`)
If internet/cloud fails at the venue:
1. Double-click **`START_TRACEFORGE.bat`** in the project root.
2. Open **`http://127.0.0.1:5173/`**.
3. Everything runs offline via local SQLite (`backend/data/traceforge.db`), deterministic rule investigation, recorded market snapshots, Replay Lab, Scenario Lab, and PDF generation.
