"""Tests for health, demo loading, dashboard summary, and demo reset."""


def test_health_endpoint(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["database_connected"] is True
    assert body["safety_policy"]["read_only_mode"] is True
    assert body["safety_policy"]["can_place_real_orders"] is False


def test_demo_load_and_reset(client):
    # Startup lifespan seeds the 9 canonical demo traces; verify idempotent reload skips duplicates
    load_again = client.post("/api/demo/load")
    assert load_again.status_code == 200
    assert load_again.json()["loaded"] is False
    assert load_again.json()["trace_count"] == 9

    # Reset clears database, then load repopulates cleanly
    reset_res = client.delete("/api/demo/reset")
    assert reset_res.status_code == 200
    assert reset_res.json()["reset"] is True

    dash_after = client.get("/api/dashboard/summary")
    assert dash_after.status_code == 200
    assert dash_after.json()["metrics"]["total_execution_traces"] == 0

    load_res = client.post("/api/demo/load")
    assert load_res.status_code == 200
    assert load_res.json()["loaded"] is True
    assert load_res.json()["trace_count"] == 9

    dash = client.get("/api/dashboard/summary")
    assert dash.status_code == 200
    summary = dash.json()
    assert summary["metrics"]["total_execution_traces"] == 9
    assert summary["metrics"]["total_incidents"] >= 7
    assert summary["metrics"]["duplicate_execution_alerts"] >= 1
    assert summary["featured_incident"] is not None
    assert summary["featured_incident"]["trace_id"] == "trc_delta_phantom01"
