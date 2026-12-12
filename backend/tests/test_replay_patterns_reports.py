"""Tests for replay engine, pattern aggregation, and forensic report generation/export."""


def test_replay_patterns_and_reports(client):
    client.post("/api/demo/load")

    # 1. Replay for Phantom Double-Execution
    rpl_res = client.get("/api/replay/trc_delta_phantom01")
    assert rpl_res.status_code == 200
    rpl = rpl_res.json()
    assert rpl["outcome_comparison"]["expected_qty"] == 2.0
    assert rpl["outcome_comparison"]["observed_qty"] == 4.0
    assert rpl["outcome_comparison"]["counterfactual_qty"] == 2.0
    assert rpl["outcome_comparison"]["prevented_excess_exposure"] == 2.0
    assert len(rpl["original_events"]) == 14
    assert any(e["event_type"] == "WEBHOOK_DEDUPLICATED" for e in rpl["counterfactual_events"])
    assert rpl["simulated_orderbook"]["is_simulated"] is True

    # 2. Replay L2 orderbook for partial fill liquidity scenario
    liq_rpl = client.get("/api/replay/trc_delta_partial05").json()
    assert liq_rpl["simulated_orderbook"]["liquidity_regime"] == "THIN_TOP_OF_BOOK"

    # 3. Pattern intelligence aggregation
    pat_res = client.get("/api/patterns")
    assert pat_res.status_code == 200
    pat = pat_res.json()
    assert pat["total_traces_analyzed"] == 9
    pattern_types = {p["pattern_type"]: p["affected_trace_count"] for p in pat["patterns"]}
    assert pattern_types["REPEATED_WEBHOOK_RETRY"] >= 2
    assert pattern_types["RATE_LIMIT_REJECTION"] >= 2

    # 4. Reports list, JSON export, HTML export, and real PDF export
    rpts = client.get("/api/reports").json()
    assert len(rpts) == 9

    rpt_detail = client.get("/api/reports/trc_delta_phantom01").json()
    assert rpt_detail["incident_category"] == "DUPLICATE_EXECUTION"
    assert len(rpt_detail["report_payload"]["chronological_event_table"]) == 14

    json_exp = client.get("/api/reports/trc_delta_phantom01/export?format=json")
    assert json_exp.status_code == 200
    assert "trc_delta_phantom01" in json_exp.text

    html_exp = client.get("/api/reports/trc_delta_phantom01/export?format=html")
    assert html_exp.status_code == 200
    assert "<html" in html_exp.text.lower()
    assert "Phantom Double-Execution" in html_exp.text

    pdf_exp = client.get("/api/reports/trc_delta_phantom01/export?format=pdf")
    assert pdf_exp.status_code == 200
    assert pdf_exp.headers["content-type"] == "application/pdf"
    assert pdf_exp.content.startswith(b"%PDF")

    # 5. Human review update propagates to report
    inv_id = rpt_detail["investigation_id"]
    patch_res = client.patch(
        f"/api/investigations/{inv_id}/review",
        json={"human_review_status": "APPROVED"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["human_review_status"] == "APPROVED"
    updated_rpt = client.get("/api/reports/trc_delta_phantom01").json()
    assert updated_rpt["human_review_status"] == "APPROVED"
