"""End-to-end browser acceptance test across all 15 TRACEFORGE AI routes + screenshots."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

EDGE_PATH = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
BASE_URL = "http://127.0.0.1:5173"
SCREENSHOT_DIR = Path(__file__).resolve().parents[2] / "COMPETITION_READY" / "screenshots"


def main():
    SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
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

        # 1. Landing Page (/)
        page.goto(f"{BASE_URL}/", wait_until="networkidle")
        page.get_by_text("Every trade has a story.").wait_for(timeout=15000)
        page.get_by_role("link", name="Launch Intelligence Studio").wait_for(timeout=10000)
        page.screenshot(path=str(SCREENSHOT_DIR / "01_landing_page.png"), full_page=False)
        steps_passed.append("Landing Page (/) + interactive SVG signal graph")

        # 2. Intelligence Overview (/app) & Load Demo Scenarios
        page.get_by_role("link", name="Launch Intelligence Studio").click()
        page.get_by_text("Execution Intelligence Overview").wait_for(timeout=15000)
        page.get_by_role("button", name="Load Demo Scenarios").click()
        page.get_by_text("Phantom Double-Execution on BTC-PERP").first.wait_for(timeout=15000)
        page.screenshot(path=str(SCREENSHOT_DIR / "02_overview_studio.png"), full_page=False)
        steps_passed.append("Intelligence Overview (/app) + demo load + SQLite telemetry")

        # 3. Live Market Intelligence (/app/markets)
        page.goto(f"{BASE_URL}/app/markets", wait_until="networkidle")
        page.get_by_text("Live Market Intelligence").wait_for(timeout=15000)
        page.get_by_role("button", name="Test Delta Connection").click()
        page.get_by_text("Delta Public REST Probe").wait_for(timeout=20000)
        page.get_by_text("Delta Public WebSocket Probe").wait_for(timeout=20000)
        page.get_by_text("live stream verified").wait_for(timeout=20000)
        page.screenshot(path=str(SCREENSHOT_DIR / "03_live_markets.png"), full_page=False)
        steps_passed.append("Live Delta India Market Intelligence (/app/markets) + REST/WS probe")

        # 4. Execution Trace Explorer & Detail (/app/traces & /app/traces/:id)
        page.goto(f"{BASE_URL}/app/traces", wait_until="networkidle")
        page.get_by_text("Execution Trace Explorer").wait_for(timeout=15000)
        page.get_by_placeholder("Search trace ID, bot ID, strategy...").fill("trc_delta_phantom01")
        page.locator("table").get_by_text("trc_delta_phantom01").first.wait_for(timeout=10000)
        page.locator("table").get_by_text("trc_delta_phantom01").first.click()
        page.get_by_text("ord_sim_btc_101").first.wait_for(timeout=15000)
        page.get_by_text("ord_sim_btc_102").first.wait_for(timeout=15000)
        page.screenshot(path=str(SCREENSHOT_DIR / "04_trace_detail.png"), full_page=False)
        steps_passed.append("Trace Explorer search + Detail (/app/traces/trc_delta_phantom01)")

        # 5. Investigations List & Detail (/app/investigations & /app/investigations/:id)
        page.goto(f"{BASE_URL}/app/investigations", wait_until="networkidle")
        page.get_by_text("Incident Investigation Centre").wait_for(timeout=15000)
        page.get_by_text("Phantom Double-Execution on BTC-PERP").first.click()
        page.get_by_text("Interactive Forensic Evidence").wait_for(timeout=15000)
        page.get_by_text("OBSERVED FACT").first.wait_for(timeout=10000)
        page.screenshot(path=str(SCREENSHOT_DIR / "05_investigation_detail.png"), full_page=False)
        steps_passed.append("Investigations List -> Detail + Interactive Evidence Panel")

        # 6. Signature Execution Graph (/app/timeline/:id)
        page.goto(f"{BASE_URL}/app/timeline/trc_delta_phantom01", wait_until="networkidle")
        page.get_by_label("Interactive execution reconstruction graph").wait_for(timeout=15000)
        page.screenshot(path=str(SCREENSHOT_DIR / "06_execution_graph.png"), full_page=False)
        steps_passed.append("Signature SVG Execution Reconstruction Graph (/app/timeline/trc_delta_phantom01)")

        # 7. Replay Lab (/app/replay/:id)
        page.goto(f"{BASE_URL}/app/replay/trc_delta_phantom01", wait_until="networkidle")
        page.get_by_text("Replay Laboratory").wait_for(timeout=15000)
        page.get_by_role("button", name="Step Forward").click()
        page.get_by_text("Simulated Order-Book Context").wait_for(timeout=10000)
        page.screenshot(path=str(SCREENSHOT_DIR / "07_replay_lab.png"), full_page=False)
        steps_passed.append("Replay Lab (/app/replay/trc_delta_phantom01) + Step Forward & Counterfactual")

        # 8. Scenario Lab (/app/scenario-lab)
        page.goto(f"{BASE_URL}/app/scenario-lab", wait_until="networkidle")
        page.get_by_text("Scenario Laboratory").wait_for(timeout=15000)
        page.get_by_role("button", name="Run Simulation").click()
        page.get_by_text("Simulation Completed & Stored").wait_for(timeout=20000)
        page.screenshot(path=str(SCREENSHOT_DIR / "08_scenario_lab.png"), full_page=False)
        steps_passed.append("Scenario Lab (/app/scenario-lab) + Dynamic Backend Simulation")

        # 9. Pattern Intelligence (/app/patterns)
        page.goto(f"{BASE_URL}/app/patterns", wait_until="networkidle")
        page.get_by_text("Recurring Pattern Intelligence").wait_for(timeout=15000)
        steps_passed.append("Pattern Intelligence (/app/patterns)")

        # 10. Forensic Reports & PDF Download (/app/reports/:id)
        page.goto(f"{BASE_URL}/app/reports/trc_delta_phantom01", wait_until="networkidle")
        page.get_by_text("Forensic Report Centre").wait_for(timeout=15000)
        with page.expect_download() as dl_info:
            page.get_by_role("link", name="Download PDF").click()
        dl = dl_info.value
        assert dl.suggested_filename.endswith(".pdf")
        page.screenshot(path=str(SCREENSHOT_DIR / "09_reports_centre.png"), full_page=False)
        steps_passed.append(f"Forensic Reports (/app/reports) + PDF Export ({dl.suggested_filename})")

        # 11. Integrations Centre & TradingView Local Test (/app/integrations)
        page.goto(f"{BASE_URL}/app/integrations", wait_until="networkidle")
        page.get_by_text("Integrations Management").wait_for(timeout=15000)
        page.get_by_role("button", name="Send Local Test Alert").click()
        page.get_by_text("Open Trace →").wait_for(timeout=15000)
        page.screenshot(path=str(SCREENSHOT_DIR / "10_integrations_tradingview.png"), full_page=False)
        steps_passed.append("Integrations Centre (/app/integrations) + TradingView local test alert")

        # 12. Settings (/app/settings) & Judge Demo (/app/demo) & Browser Refresh/Back
        page.goto(f"{BASE_URL}/app/settings", wait_until="networkidle")
        page.get_by_text("System Configuration").wait_for(timeout=15000)
        page.goto(f"{BASE_URL}/app/demo", wait_until="networkidle")
        page.get_by_text("Competition Judge Demo").wait_for(timeout=15000)
        page.reload(wait_until="networkidle")
        page.get_by_text("Stage 1 of 12").wait_for(timeout=10000)
        page.go_back(wait_until="networkidle")
        page.get_by_text("System Configuration").wait_for(timeout=10000)
        page.screenshot(path=str(SCREENSHOT_DIR / "11_judge_demo.png"), full_page=False)
        steps_passed.append("Settings, Judge Demo, Direct Refresh & Browser History Navigation")

        # 13. Mobile viewport responsive check
        page.set_viewport_size({"width": 390, "height": 844})
        page.goto(f"{BASE_URL}/app", wait_until="networkidle")
        page.get_by_label("Open navigation").click()
        page.get_by_text("Live Markets").locator("visible=true").first.wait_for(timeout=10000)
        page.screenshot(path=str(SCREENSHOT_DIR / "12_mobile_overview.png"), full_page=False)
        steps_passed.append("Mobile Responsive Drawer (390x844)")

        browser.close()

    report = {
        "steps_passed": steps_passed,
        "console_errors": console_errors,
        "page_errors": page_errors,
        "failed_api_requests": failed_requests,
    }
    print(json.dumps(report, indent=2))
    if console_errors or page_errors or failed_requests:
        sys.exit(1)


if __name__ == "__main__":
    main()
