# TRACEFORGE AI — Technical Judge Q&A

**Q1: Does TRACEFORGE AI claim that Delta Exchange's live Trading Bot lacks idempotency or has a vulnerability?**  
**A:** No. All scenarios in this prototype are explicitly labelled **simulated integration scenarios** demonstrating common algorithmic webhook-to-API integration failure modes (such as delayed acknowledgements triggering client retries). We make no claims about Delta Exchange's internal production safeguards.

**Q2: How does the "AI Root-Cause Investigator" work if no external LLM API key is configured?**  
**A:** By default, the investigator runs in **`DETERMINISTIC_RULES_ONLY`** mode (`app/services/investigator.py`). It evaluates verifiable rules over stored telemetry (SHA-256 payload digests, order counts, `AUTH_CHECK` errors, HTTP 429 rejections, `slippage_bps`, and timestamp gaps) and outputs an explainable **Evidence Strength** rubric (`STRONG_CORROBORATED`, `MODERATE_SINGLE_SIGNAL`, `WEAK_INSUFFICIENT`) instead of arbitrary confidence percentages. An optional evidence-constrained LLM adapter can be enabled via environment variables, and the UI always discloses which mode produced the explanation.

**Q3: How do you prevent the investigator from hallucinating when logs are incomplete?**  
**A:** Both `timeline.py` and `investigator.py` check for missing lifecycle stages (`SIGNAL_RECEIVED`, `WEBHOOK_RECEIVED`, `AUTH_CHECK`, `RATE_LIMIT_CHECK`, `ORDER_SUBMITTED`, and terminal fill/reject/cancel) and out-of-order timestamps. When critical stages are absent, `investigator.py` classifies the trace as `UNKNOWN`, populates `missing_evidence`, sets `evidence_strength = WEAK_INSUFFICIENT`, and refuses to fabricate missing events.

**Q4: How are duplicate webhooks correlated into the same trace if the second request lacks a trace ID?**  
**A:** `correlation.py` (`_find_matching_trace`) checks: (1) explicit `trace_id`, (2) matching `order_id`, `signal_id`, or `client_order_id`, and (3) matching canonical **SHA-256 payload hash** within a 180-second window for the same `(bot_id, instrument)`. Sensitive keys (`api_secret`, `authorization`, `signature`, etc.) are redacted *before* storage.

**Q5: Is the Replay Lab just a frontend animation?**  
**A:** No. `GET /api/replay/{trace_id}` (`app/services/replay.py`) computes the original snapshot, counterfactual event sequence, exposure delta (`prevented_excess_exposure`), and synthetic L2 order-book snapshot on the backend and persists a `ReplaySession` in SQLite. Identical inputs produce identical replay outputs deterministically.

**Q6: Could TRACEFORGE AI accidentally place a live trade or modify bot settings?**  
**A:** No. `SAFETY_POLICY` in `app/config.py` enforces `read_only_mode=True`, `can_place_real_orders=False`, `can_modify_positions=False`, `can_cancel_orders=False`, and `can_auto_modify_bot_config=False`. Every recommendation is strictly advisory and requires human operator review (`PATCH /api/investigations/{id}/review`).
