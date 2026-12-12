# TRACEFORGE AI — Project Overview & Feature Readiness Matrix

## 1. The Problem

Algorithmic trading pipelines spanning TradingView signals, webhook gateways, trading bots, HMAC authentication, rate-limit guards, and exchange APIs produce fragmented telemetry across separate systems. When an order fails, duplicates, delays, or slips, traders cannot easily answer *what happened*, *where it diverged*, *why*, and *whether an idempotency or timeout change would have prevented it*.

## 2. What TRACEFORGE AI Does

TRACEFORGE AI acts as an independent, strictly **read-only** execution observability and incident-forensics layer:
- Binds fragmented lifecycle events under a unified `trc_delta_*` trace using deterministic correlation and SHA-256 payload fingerprinting.
- Reconstructs exact chronological timelines with visual branching execution lanes for retries and duplicate orders.
- Investigates anomalies deterministically across `DUPLICATE_EXECUTION`, `AUTH`, `EXCHANGE`, `NETWORK`, `LIQUIDITY`, `SLIPPAGE`, `SIGNAL`, `NO_INCIDENT`, and `UNKNOWN`, with explainable evidence strength (`STRONG_CORROBORATED`, `MODERATE_SINGLE_SIGNAL`, `WEAK_INSUFFICIENT`).
- Replays executions step-by-step against simulated counterfactual safeguards (e.g., 30-second idempotency deduplication) and synthetic Level-2 order-book snapshots.
- Synthesizes custom failure scenarios live in the **Custom Scenario Lab**.
- Aggregates recurring cross-trace and cross-bot patterns.
- Exports audit-ready **PDF**, **JSON**, and **Print-Friendly HTML** forensic reports.

---

## 3. Feature Implementation Status Matrix

| Feature / Module | Status | Notes |
| :--- | :--- | :--- |
| Module 1: Unified Execution Trace & Correlation (`trc_delta_*`) | **Implemented and tested** | Deterministic SHA-256 hashing, secret redaction, SQLite persistence (`traces`, `execution_events`, `webhook_deliveries`, `simulated_orders`) |
| Module 2: Timeline Reconstruction & Branching Flow Diagram | **Implemented and tested** | Chronological ordering, `main` vs `retry-branch-1` flow diagram, out-of-order & missing-event warnings |
| Module 3: Root-Cause Investigator | **Implemented and tested** | Deterministic rule engine (`DETERMINISTIC_RULES_ONLY`), evidence-strength rubric, alternative explanations, missing evidence checks |
| Optional External LLM Synthesis Adapter | **Simulated / Optional** | Disabled by default (`TRACEFORGE_LLM_API_KEY` unset); falls back cleanly to deterministic rule synthesis without fabricating LLM claims |
| Module 4: Evidence-Backed Forensic Reports (PDF & JSON) | **Implemented and tested** | Real ReportLab binary PDF download (`/export?format=pdf`), JSON export, print-friendly HTML |
| Module 5: Deterministic Replay & Counterfactual Engine | **Implemented and tested** | Play/Pause/Restart/Step/Speed controls, counterfactual comparison, synthetic L2 order-book fixtures |
| Module 6: Recurring Pattern Intelligence | **Implemented and tested** | SQLite aggregation across traces/bots, dataset adequacy disclosures, drill-down links |
| Interactive Custom Scenario Lab (`POST /api/simulations/run`) | **Implemented and tested** | Live parameter configuration (retries, ACK delay, auth, HTTP 429, liquidity, idempotency ON/OFF) |
| Judge Demo Mode (11-Stage Guided Walkthrough) | **Implemented and tested** | Top-bar toggle, stage navigation, and clean demo reset |
| Delta Exchange Live Trading Connection | **Simulated (By Design)** | Read-only schema adapters (`TradingViewWebhookAdapter`, `DeltaSimulatedRestAdapter`, `DeltaSimulatedWsAdapter`) for safe local demo; no live exchange credentials or orders |
