# TRACEFORGE AI — Known Limitations & Empirical Protocol Notes

1. **Delta Exchange India Public WebSocket Endpoint Behavior**  
   While official Delta docs reference `wss://public-socket.india.delta.exchange`, empirical testing showed `v2/ticker` subscriptions on that host return `"subscription forbidden on this invalid channel"`, whereas **`wss://socket.india.delta.exchange`** streams `enable_heartbeat`, `v2/ticker`, `l2_orderbook`, and `all_trades` cleanly. TRACEFORGE uses `wss://socket.india.delta.exchange` by default.

2. **TradingView External Alert Delivery Requires Public HTTPS**  
   TradingView delivers alerts strictly to public HTTP (80) or HTTPS (443) IPv4 URLs with a 3-second timeout. On `localhost`, only local test alerts (`source_mode="local_test"`) arrive unless the operator exposes **only** `POST /api/webhooks/tradingview` through a restricted reverse proxy or HTTPS tunnel (never exposing `/docs`, admin routes, or SQLite).

3. **Delta Testnet Credentials Optional / Read-Only Guarantee**  
   Public India Testnet REST (`https://cdn-ind.testnet.deltaex.org/v2/tickers/BTCUSD`) is verified reachable (HTTP 200), but authenticated order placement on Testnet is not executed because no `DELTA_TESTNET_API_KEY`/`DELTA_TESTNET_API_SECRET` credentials are configured and TRACEFORGE is strictly a read-only diagnostic layer.

4. **Gemini Free Tier Rate Limit (15 RPM)**  
   `gemini-3.5-flash-lite` free tier enforces 15 requests/minute; rapid burst testing (such as immediate back-to-back invocations after pytest) may hit HTTP `429 RESOURCE_EXHAUSTED`, in which case TRACEFORGE cleanly falls back to deterministic rule-based investigation without failing the UI or API.

5. **Synthetic Execution Telemetry Separation**  
   Simulated order IDs (`ord_sim_*`), counterfactual outcomes, and Scenario Lab simulations are explicitly marked as simulated and must never be presented as verified exchange-side incidents on Delta Exchange.
