# TRACEFORGE AI — 5-Minute Live Demonstration Script

Use the built-in **Judge Demo** bar (top-right button in the header) or follow this exact 5-minute flow at **http://127.0.0.1:5173**:

---

### Minute 0:00 – 0:45 | Problem & Execution Intelligence Overview
1. Open **Overview** (`/`). Point out live SQLite KPI cards (traces, incidents, duplicate alerts, auth failures, rate limits), fault-domain and severity charts, and the **Featured Critical Incident: Phantom Double-Execution on BTC-PERP**.
2. Explain the Round 1 problem: TradingView signals, webhook retries, auth checks, rate limits, and exchange fills live in fragmented logs.

### Minute 0:45 – 2:00 | Flagship Scenario: Phantom Double-Execution Forensics
1. Click **Open Forensic Investigation**.
2. Highlight **Expected** (`BUY 2 BTC-PERP`, 1 order) vs **Observed** (`4 BTC-PERP`, 2 orders: `ord_sim_btc_101` & `ord_sim_btc_102`).
3. Show **Evidence Separation**: `OBSERVED FACT` (identical SHA-256 payload digests on `evt_ph_03` and `evt_ph_10`), `RULE-BASED FINDING`, `RULE SYNTHESIS`, and `SIMULATED COUNTERFACTUAL`, alongside **Explainable Evidence Strength (`STRONG_CORROBORATED`)** and **Alternative Explanations Considered**.

### Minute 2:00 – 2:45 | Timeline Reconstruction & Branching Execution Flow
1. Click **Timeline** (`trc_delta_phantom01`).
2. Show the **Visual Execution Flow Diagram** splitting into `Main Execution Lane` and `Branch: retry-branch-1`.
3. Point out the **Latency Warning** (`2,600 ms` ACK delay on `evt_ph_09`) and expand `evt_ph_10` to show redacted credentials (`"[REDACTED_SENSITIVE]"`).

### Minute 2:45 – 3:30 | Deterministic Replay & Counterfactual Proof
1. Click **Replay** (`trc_delta_phantom01`).
2. Step through or click **Start Replay** to compare **Original Recorded Execution** (`4 BTC-PERP`) side-by-side with **Counterfactual: 30s Idempotency Policy Enabled** (`2 BTC-PERP`, `2.0 BTC-PERP` excess exposure prevented).
3. Briefly switch the trace selector to `trc_delta_partial05` to show the **Simulated L2 Order-Book Snapshot** under `THIN_TOP_OF_BOOK` liquidity.

### Minute 3:30 – 4:15 | Live Custom Scenario Lab (Beyond Predefined Demos)
1. Click the **Custom Scenario Lab** tab.
2. Run a simulation with `2 webhook deliveries` and `Idempotency OFF` → produces `DOUBLE_EXECUTED`.
3. Toggle **Idempotency Protection Enabled ON** and click **Run Simulation** → produces `SUCCESS` (duplicate suppressed), proving dynamic backend calculation and SQLite persistence.

### Minute 4:15 – 5:00 | Forensic PDF Report, Pattern Intelligence & Safety
1. Open **Reports** (`trc_delta_phantom01`) and click **Download PDF** to show the audit-ready ReportLab PDF export.
2. Open **Pattern Intelligence** to show recurring retries, HTTP 429 bursts, auth drift, and slippage across bots.
3. Open **Settings** to show the strict `READ-ONLY` safety guardrails and **Reset Demo Data** button for the next judge.
