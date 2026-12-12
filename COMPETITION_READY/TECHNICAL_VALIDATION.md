# TRACEFORGE AI — Technical Validation & Benchmark Report

All metrics below were measured directly on the local Windows SQLite prototype by executing:

```powershell
backend\.venv\Scripts\python.exe backend\scripts\validate_and_benchmark.py
```

---

## 1. Dataset Disclosure

- **Labelled Scenario Fixtures:** 9 synthetic execution traces (`trc_delta_phantom01` through `trc_delta_ratelim09`) covering normal execution, phantom double-execution (BTC-PERP), duplicate webhook execution (ETH-PERP), expired auth, HTTP 429 rate-limit rejection, delayed network ACK, partial fill (thin liquidity), unexpected slippage (`63 bps`), and recurring rate-limit retry.
- **Additional Edge-Case Fixtures:** 3 targeted validation tests (SHA-256 webhook correlation, missing-telemetry `UNKNOWN` handling, and Custom Scenario Lab idempotency toggle ON vs OFF).
- **Limitation:** These measurements reflect local SQLite prototype execution on synthetic fixtures, not live exchange traffic or production scale.

---

## 2. Actual Measured Results

| Metric | Measured Value |
| :--- | :--- |
| Labelled Fixture Fault Classification | **9 / 9 (100.0%)** |
| False Positives on Normal Execution (`trc_delta_healthy06`) | **0** |
| Trace Correlation Correctness (SHA-256 retry match) | **True** |
| Deterministic Replay Repeatability (identical outputs) | **True** |
| Missing-Events Edge Case Safe (`UNKNOWN` + `missing_evidence`) | **True** |
| Custom Simulation Idempotency Toggle Validated (`DOUBLE_EXECUTED` → `SUCCESS`) | **True** |
| Average Event Ingestion Latency | **26.3 ms** |
| Average Investigation Processing Time | **20.78 ms** |
| Average Replay Generation Time | **8.96 ms** |

---

## 3. Per-Fixture Classification Output

| Trace ID | Expected Domain | Predicted Domain | Evidence Strength | Latency (ms) | Match |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `trc_delta_phantom01` | `DUPLICATE_EXECUTION` | `DUPLICATE_EXECUTION` | `STRONG_CORROBORATED` | 20.05 | Yes |
| `trc_delta_authfail02` | `AUTH` | `AUTH` | `STRONG_CORROBORATED` | 21.10 | Yes |
| `trc_delta_ratelim03` | `EXCHANGE` | `EXCHANGE` | `STRONG_CORROBORATED` | 22.28 | Yes |
| `trc_delta_netdelay04` | `NETWORK` | `NETWORK` | `MODERATE_SINGLE_SIGNAL` | 19.77 | Yes |
| `trc_delta_partial05` | `LIQUIDITY` | `LIQUIDITY` | `STRONG_CORROBORATED` | 19.68 | Yes |
| `trc_delta_healthy06` | `NO_INCIDENT` | `NO_INCIDENT` | `STRONG_CORROBORATED` | 19.85 | Yes |
| `trc_delta_dupretry07` | `DUPLICATE_EXECUTION` | `DUPLICATE_EXECUTION` | `STRONG_CORROBORATED` | 20.19 | Yes |
| `trc_delta_slippage08` | `SLIPPAGE` | `SLIPPAGE` | `STRONG_CORROBORATED` | 24.20 | Yes |
| `trc_delta_ratelim09` | `EXCHANGE` | `EXCHANGE` | `STRONG_CORROBORATED` | 19.87 | Yes |
