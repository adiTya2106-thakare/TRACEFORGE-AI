# TRACEFORGE AI — Known Limitations & Scope Disclosures

1. **Simulated Telemetry & Synthetic Order-Book Fixtures**:
   - All execution scenarios (`trc_delta_phantom01` through `trc_delta_ratelim09`), timestamps, and Level-2 order-book depth snapshots are synthetic local fixtures generated for safe competition demonstration.
   - Counterfactual sequences illustrate modeled policy behaviour (e.g., `30s` idempotency deduplication) and are never presented as actual historical exchange events.

2. **No Live Delta Exchange Account Integration**:
   - By safety design (`SAFETY_POLICY.read_only_mode = True`), TRACEFORGE AI never connects to live Delta Exchange accounts, never accepts private exchange API keys/secrets, and never places, modifies, or cancels live orders.
   - Provided REST and WebSocket adapters (`DeltaSimulatedRestAdapter`, `DeltaSimulatedWsAdapter`) are local schema translation layers and do not imply official endorsement or live exchange connectivity.

3. **Deterministic Investigation Mode by Default**:
   - No paid external LLM API is required or configured by default. Root-cause diagnosis runs via deterministic forensic rules (`DETERMINISTIC_RULES_ONLY`) and explicitly labels its synthesis accordingly.
   - An optional evidence-constrained AI endpoint (`TRACEFORGE_LLM_ENDPOINT`, `TRACEFORGE_LLM_API_KEY`) can be wired via environment variables without changing the deterministic rule foundation.

4. **Dataset Size & Statistical Scope**:
   - Pattern Intelligence operates on the traces stored in local SQLite (`9` canonical demo traces plus any user-simulated/ingested traces). When sample counts are low (`< 5` traces or single-occurrence patterns), the UI explicitly warns against extrapolating long-term statistical trends.

5. **Local Single-User Prototype Storage**:
   - Persistence uses local SQLite (`backend/data/traceforge.db`) without multi-tenant authentication or distributed message queues (e.g., Kafka/Redis), which would be added in a production AlgoHub deployment.
