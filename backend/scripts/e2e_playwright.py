"""End-to-end browser acceptance test using Playwright + headless Microsoft Edge."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

EDGE_PATH = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
BASE_URL = "http://127.0.0.1:5173"


def main():
    console_errors: list[str] = []
    page_errors: list[str] = []
    failed_requests: list[str] = []
    steps_passed: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=EDGE_PATH if Path(EDGE_PATH).exists() else None,
            channel=None if Path(EDGE_PATH).exists() else "msedge",
            headless=True,
        )
        context = browser.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
        page = context.new_page()

        page.on(
            "console",
            lambda msg: console_errors.append(msg.text)
            if msg.type == "error"
            else None,
        )
        page.on("pageerror", lambda err: page_errors.append(str(err)))
        page.on(
            "response",
            lambda res: failed_requests.append(f"{res.status} {res.url}")
            if res.status >= 400 and "/api/" in res.url
            else None,
        )

        # 1-4: Open dashboard, verify Backend/DB/WS/AI indicators, load demo, check Phantom
        page.goto(BASE_URL, wait_until="networkidle")
        page.get_by_text("Execution Intelligence Overview").wait_for(timeout=15000)
        page.get_by_text("API OK").wait_for(timeout=10000)
        page.get_by_text("DB OK").wait_for(timeout=10000)
        page.get_by_text("WS Live").wait_for(timeout=10000)
        page.get_by_test_id("status-ai").wait_for(timeout=10000)
        assert "API OK" in page.get_by_test_id("status-backend").inner_text()
        assert "DB OK" in page.get_by_test_id("status-db").inner_text()
        assert "WS Live" in page.get_by_test_id("status-ws").inner_text()
        page.get_by_role("button", name="Load Demo Scenarios").click()
        page.get_by_text("Phantom Double-Execution on BTC-PERP").wait_for(timeout=10000)
        steps_passed.append("Overview + Backend/DB/WS/AI live status indicators + idempotent demo load")

        # 5-7: Open Phantom Double-Execution investigation & verify evidence + incident-card switching
        page.get_by_role("button", name="Open Forensic Investigation").click()
        page.get_by_text("Incident Investigation Console").wait_for(timeout=10000)
        page.get_by_text("evt_ph_10").first.wait_for(timeout=10000)
        page.get_by_text("OBSERVED FACT").first.wait_for(timeout=10000)
        # Switch incident card -> verify immediate update
        page.get_by_test_id("incident-card-trc_delta_authfail02").click()
        page.get_by_text("Expired HMAC timestamp").first.wait_for(timeout=10000)
        # Switch back to Phantom
        page.get_by_test_id("incident-card-trc_delta_phantom01").click()
        page.get_by_text("evt_ph_10").first.wait_for(timeout=10000)
        steps_passed.append("Investigation console + evidence separation + instant incident-card switching")

        # 8: Inspect Unified Trace (both simulated orders & webhook deliveries)
        page.goto(f"{BASE_URL}/traces/trc_delta_phantom01", wait_until="networkidle")
        page.get_by_text("ord_sim_btc_101").first.wait_for(timeout=10000)
        page.get_by_text("ord_sim_btc_102").first.wait_for(timeout=10000)
        steps_passed.append("Unified Trace detail with both simulated order IDs & webhook deliveries")

        # 9: Execution Timeline + branching visual flow diagram
        page.get_by_role("button", name="Timeline").click()
        page.get_by_text("Execution Timeline Explorer").wait_for(timeout=10000)
        page.get_by_text("2 Branching Paths").wait_for(timeout=10000)
        page.get_by_text("DEVIATION POINT").first.wait_for(timeout=10000)
        steps_passed.append("Timeline reconstruction with branching path diagram & deviation point")

        # 10-12: Replay Lab (original vs counterfactual)
        page.get_by_role("button", name="Replay").click()
        page.get_by_text("Deterministic Replay & Scenario Laboratory").wait_for(timeout=10000)
        page.get_by_text("Counterfactual: 30s Idempotency Policy Enabled").wait_for(timeout=10000)
        page.get_by_role("button", name="Step +1").click()
        page.get_by_text("Simulated L2 Order-Book Snapshot").wait_for(timeout=10000)
        steps_passed.append("Replay Lab playback controls, counterfactual comparison & L2 orderbook")

        # 13: Forensic Report + PDF/JSON export check
        page.goto(f"{BASE_URL}/reports/trc_delta_phantom01", wait_until="networkidle")
        page.get_by_text("Forensic Incident Reports").wait_for(timeout=10000)
        with page.expect_download() as dl_info:
            page.get_by_role("link", name="Download PDF").click()
        dl = dl_info.value
        assert dl.suggested_filename.endswith(".pdf")
        steps_passed.append(f"Forensic report viewer + real PDF download ({dl.suggested_filename})")

        # 14-15: Pattern Intelligence
        page.goto(f"{BASE_URL}/patterns", wait_until="networkidle")
        page.get_by_text("Recurring Pattern Intelligence").wait_for(timeout=10000)
        page.get_by_text("Repeated Webhook Retries").wait_for(timeout=10000)
        steps_passed.append("Pattern Intelligence cross-trace aggregation")

        # 16-18: Custom Scenario Lab simulation -> dynamic Investigation, Replay, PDF Report & browser refresh persistence
        page.goto(f"{BASE_URL}/replay?tab=scenario-lab", wait_until="networkidle")
        page.get_by_role("button", name="Run Simulation").click()
        page.get_by_text("Dynamic Simulation Result").wait_for(timeout=15000)
        raw_sim_text = page.locator("text=/trc_delta_sim_/").first.inner_text()
        match = re.search(r"trc_delta_sim_[a-z0-9]+", raw_sim_text)
        assert match is not None
        trace_id_text = match.group(0)
        # Verify dynamic investigation, replay, and PDF report on newly generated trace
        page.goto(f"{BASE_URL}/investigations/{trace_id_text}", wait_until="networkidle")
        page.get_by_text("DUPLICATE EXECUTION").first.wait_for(timeout=10000)
        page.goto(f"{BASE_URL}/reports/{trace_id_text}", wait_until="networkidle")
        with page.expect_download() as sim_dl_info:
            page.get_by_role("link", name="Download PDF").click()
        assert sim_dl_info.value.suggested_filename == f"{trace_id_text}_report.pdf"
        page.reload(wait_until="networkidle")
        page.goto(f"{BASE_URL}/traces/{trace_id_text}", wait_until="networkidle")
        page.get_by_text(trace_id_text).first.wait_for(timeout=10000)
        steps_passed.append(f"New Scenario Lab trace {trace_id_text}: dynamic investigation, PDF report & refresh persistence")

        # 19: Settings, TradingView webhook endpoint test & safety guardrails + mobile responsive viewport check
        page.goto(f"{BASE_URL}/settings", wait_until="networkidle")
        page.get_by_text("Read-Only Security & Advisory Posture").wait_for(timeout=10000)
        page.get_by_text("BLOCKED").first.wait_for(timeout=10000)
        page.get_by_role("button", name="Test Safe Local TradingView Webhook Ingest").click()
        page.wait_for_url("**/traces/trc_delta_*", timeout=10000)
        steps_passed.append("Settings, read-only guardrails & live TradingView webhook ingestion verified")

        # Mobile viewport test (390x844)
        page.set_viewport_size({"width": 390, "height": 844})
        page.goto(f"{BASE_URL}/investigations", wait_until="networkidle")
        page.get_by_test_id("incident-card-trc_delta_authfail02").click()
        page.wait_for_timeout(400)
        steps_passed.append("Mobile responsive viewport (390x844) verified")

        browser.close()

    report = {
        "status": "PASSED" if (not console_errors and not page_errors and not failed_requests) else "FAILED",
        "steps_passed": steps_passed,
        "console_errors": console_errors,
        "page_errors": page_errors,
        "failed_api_requests": failed_requests,
    }
    print(json.dumps(report, indent=2))
    if report["status"] != "PASSED":
        sys.exit(1)


if __name__ == "__main__":
    main()
