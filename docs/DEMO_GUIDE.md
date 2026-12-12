# TRACEFORGE AI — Judge & Operator Demo Guide

This walkthrough demonstrates the complete end-to-end forensic workflow of **TRACEFORGE AI** on simulated Delta Exchange AlgoHub telemetry.

---

## 1. Loading the Demo Scenarios

1. Open **http://127.0.0.1:5173** in your browser.
2. On startup, the backend automatically seeds the 8 synthetic execution traces (the 6 canonical scenarios plus 2 recurring pattern traces).
3. You can also click **"Load Demo Scenarios"** in the Overview header (or **"Demo Mode"** in the top bar) at any time to reload a clean dataset, or go to **Settings** to test **Reset Demo Data** (with confirmation modal) and **Load / Reload Demo Data**.

---

## 2. Demonstrating the Signature Scenario: Phantom Double-Execution

1. On the **Execution Intelligence Overview**, inspect the **Featured Critical Incident** card (`trc_delta_phantom01 — Phantom Double-Execution on BTC-PERP`).
   - Notice **Expected Intent**: `BUY 2 BTC-PERP` (1 order).
   - Notice **Observed Exposure**: `4 BTC-PERP (2 orders)`.
2. Click **"Open Forensic Investigation"**.
3. On the **Incident Investigation Console**:
   - Review **Expected Execution** vs **Actually Observed**.
   - Inspect the **Deviation Point** (`evt_ph_10`) and **Likely Root Cause** (webhook retry after simulated 2,600 ms acknowledgement latency without idempotency deduplication).
   - Inspect the **Supporting Forensic Evidence** panel showing separate badges for:
     - `OBSERVED FACT` (matching SHA-256 payload hashes across `evt_ph_03` and `evt_ph_10`, plus `ord_sim_btc_101` and `ord_sim_btc_102`)
     - `RULE-BASED FINDING`
     - `AI-GENERATED EXPLANATION`
     - `SIMULATED COUNTERFACTUAL`
   - Test the human-in-the-loop review workflow by clicking **Approve Finding**.

---

## 3. Demonstrating Timeline Reconstruction

1. From the Investigation Console (or left sidebar), click **Timeline** (`trc_delta_phantom01`).
2. Observe:
   - The **Timeline Integrity & Latency Warnings** banner flagging the `2,600 ms` gap between `ORDER_SUBMITTED` (`evt_ph_08`) and `EXCHANGE_ACK` (`evt_ph_09`).
   - The chronological vertical timeline with exact UTC timestamps, `[SIM]` markers, and `+ms` deltas.
   - Click any node to expand its **SHA-256 Payload Digest** and **Sanitized Event Payload** (notice `api_secret` is safely redacted as `"[REDACTED_SENSITIVE]"`).

---

## 4. Demonstrating the Deterministic Replay Laboratory

1. Click **Replay** (`trc_delta_phantom01`) to open the **Replay Lab**.
2. Click **Start Replay** or **Step +1**, and adjust playback speed (`0.5x` – `4x`).
3. Compare the left panel (**Original Recorded Execution** — 2 orders, 4.0 BTC-PERP) against the right panel (**Counterfactual: 30s Idempotency Deduplication Window Enabled** — `evt_ph_10` is converted to `WEBHOOK_DEDUPLICATED`, preventing `2.0 BTC-PERP` excess exposure).
4. Switch the trace selector dropdown to `trc_delta_partial05` (Partial Fill / Liquidity Scenario) to inspect the **Simulated L2 Order-Book Snapshot** under `THIN_TOP_OF_BOOK` liquidity regime.

---

## 5. Exploring Recurring Patterns & Generating Forensic Reports

1. Open **Pattern Intelligence** in the sidebar to inspect cross-trace frequency charts, affected bot workflows, and the **Dataset Scope Notice**.
2. Open **Reports** (`trc_delta_phantom01`) to inspect the full forensic report.
3. Click **Download JSON** for machine-readable audit export, or **Print-Friendly HTML** / **Print / Export PDF** for review-ready output.
