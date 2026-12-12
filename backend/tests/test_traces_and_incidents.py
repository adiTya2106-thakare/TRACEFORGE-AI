"""Tests for trace filtering, sorting, pagination, and incident endpoints."""


def test_traces_filter_sort_pagination_and_incidents(client):
    client.post("/api/demo/load")

    # Pagination
    p1 = client.get("/api/traces?page=1&page_size=4").json()
    assert p1["total"] == 8
    assert p1["total_pages"] == 2
    assert len(p1["items"]) == 4

    # Filter by instrument + execution_result
    btc_double = client.get("/api/traces?instrument=BTC-PERP&execution_result=DOUBLE_EXECUTED").json()
    assert btc_double["total"] == 1
    assert btc_double["items"][0]["trace_id"] == "trc_delta_phantom01"

    # Search by trace_id
    search_res = client.get("/api/traces?search=authfail").json()
    assert search_res["total"] == 1
    assert search_res["items"][0]["execution_result"] == "REJECTED_AUTH"

    # Incidents list & detail
    incidents = client.get("/api/incidents").json()
    assert len(incidents) >= 6
    featured = incidents[0]
    assert featured["is_featured"] is True

    inc_detail = client.get(f"/api/incidents/{featured['incident_id']}").json()
    assert inc_detail["trace_id"] == "trc_delta_phantom01"
    assert inc_detail["investigation"]["fault_domain"] == "DUPLICATE_EXECUTION"

    # 404 handling
    missing = client.get("/api/traces/trc_delta_does_not_exist")
    assert missing.status_code == 404
