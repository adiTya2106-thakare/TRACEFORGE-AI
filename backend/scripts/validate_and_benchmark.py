"""Benchmark and Technical Validation script for TRACEFORGE AI."""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from sqlalchemy.orm import sessionmaker  # noqa: E402
from app.database import create_db_engine, init_db  # noqa: E402
from app.schemas import CustomSimulationRequest, EventIngestRequest  # noqa: E402
from app.services.correlation import ingest_event  # noqa: E402
from app.services.demo_loader import load_demo_data  # noqa: E402
from app.services.investigator import investigate_trace  # noqa: E402
from app.services.replay import get_or_create_replay  # noqa: E402
from app.services.simulator import run_custom_simulation  # noqa: E402


LABELLED_FIXTURES = [
    ("trc_delta_phantom01", "DUPLICATE_EXECUTION"),
    ("trc_delta_authfail02", "AUTH"),
    ("trc_delta_ratelim03", "EXCHANGE"),
    ("trc_delta_netdelay04", "NETWORK"),
    ("trc_delta_partial05", "LIQUIDITY"),
    ("trc_delta_healthy06", "NO_INCIDENT"),
    ("trc_delta_dupretry07", "DUPLICATE_EXECUTION"),
    ("trc_delta_slippage08", "SLIPPAGE"),
    ("trc_delta_ratelim09", "EXCHANGE"),
]


def main():
    tmp_db = BACKEND_ROOT / "data" / "benchmark_temp.db"
    if tmp_db.exists():
        tmp_db.unlink()

    eng = create_db_engine(f"sqlite:///{tmp_db.as_posix()}")
    init_db(eng)
    Session = sessionmaker(bind=eng, autoflush=False, autocommit=False, future=True)
    db = Session()

    try:
        load_demo_data(db, force_reload=True)

        # 1. Measure investigation processing time & labelled fixture classification
        inv_times_ms: list[float] = []
        fixture_results = []
        correct_classifications = 0
        false_positives_on_normal = 0

        for trace_id, expected_domain in LABELLED_FIXTURES:
            t0 = time.perf_counter()
            inv = investigate_trace(db, trace_id)
            dt_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            inv_times_ms.append(dt_ms)
            matched = inv.fault_domain == expected_domain
            if matched:
                correct_classifications += 1
            if expected_domain == "NO_INCIDENT" and inv.fault_domain != "NO_INCIDENT":
                false_positives_on_normal += 1
            fixture_results.append({
                "trace_id": trace_id,
                "expected_domain": expected_domain,
                "predicted_domain": inv.fault_domain,
                "evidence_strength": inv.evidence_strength,
                "matched": matched,
                "latency_ms": dt_ms,
            })

        # 2. Measure event ingestion latency + correlation correctness
        ingest_times_ms: list[float] = []
        t0 = time.perf_counter()
        res1 = ingest_event(
            db,
            EventIngestRequest(
                event_id="evt_bench_01",
                event_type="WEBHOOK_RECEIVED",
                bot_id="bot_bench",
                instrument="BTC-PERP",
                expected_side="BUY",
                expected_qty=1.0,
                source="WebhookGateway",
                payload={"signal_id": "sig_bench_1", "side": "BUY", "qty": 1.0},
                correlation_info={"signal_id": "sig_bench_1"},
            ),
        )
        ingest_times_ms.append(round((time.perf_counter() - t0) * 1000.0, 2))

        t1 = time.perf_counter()
        res2 = ingest_event(
            db,
            EventIngestRequest(
                event_id="evt_bench_02",
                event_type="WEBHOOK_RECEIVED",
                bot_id="bot_bench",
                instrument="BTC-PERP",
                expected_side="BUY",
                expected_qty=1.0,
                source="WebhookGateway",
                status="DUPLICATE",
                payload={"signal_id": "sig_bench_1", "side": "BUY", "qty": 1.0},
            ),
        )
        ingest_times_ms.append(round((time.perf_counter() - t1) * 1000.0, 2))
        correlation_correct = res1[0].trace_id == res2[0].trace_id

        # 3. Measure deterministic replay latency & repeatability
        replay_times_ms: list[float] = []
        r1_t0 = time.perf_counter()
        rep1 = get_or_create_replay(db, "trc_delta_phantom01")
        replay_times_ms.append(round((time.perf_counter() - r1_t0) * 1000.0, 2))

        r2_t0 = time.perf_counter()
        rep2 = get_or_create_replay(db, "trc_delta_phantom01")
        replay_times_ms.append(round((time.perf_counter() - r2_t0) * 1000.0, 2))

        replay_deterministic = (
            rep1.original_events == rep2.original_events
            and rep1.counterfactual_events == rep2.counterfactual_events
            and rep1.outcome_comparison == rep2.outcome_comparison
        )

        # 4. Edge cases: Missing events (UNKNOWN) + Idempotency ON vs OFF in Scenario Lab
        missing_trace, _, _, _ = ingest_event(
            db,
            EventIngestRequest(
                event_id="evt_edge_missing_1",
                event_type="ORDER_SUBMITTED",
                bot_id="bot_edge",
                instrument="BTC-PERP",
                order_id="ord_edge_1",
                source="AlgoBot",
                payload={"qty": 1.0},
            ),
        )
        edge_inv = investigate_trace(db, missing_trace.trace_id)
        missing_events_handled = edge_inv.fault_domain == "UNKNOWN" and len(edge_inv.missing_evidence) > 0

        sim_off = run_custom_simulation(
            db,
            CustomSimulationRequest(webhook_deliveries=2, idempotency_enabled=False),
        )
        sim_on = run_custom_simulation(
            db,
            CustomSimulationRequest(webhook_deliveries=2, idempotency_enabled=True, ack_delay_ms=150),
        )
        counterfactual_validated = (
            sim_off.trace.execution_result == "DOUBLE_EXECUTED"
            and sim_on.trace.execution_result == "SUCCESS"
        )

        output = {
            "dataset_size": len(LABELLED_FIXTURES),
            "dataset_disclosure": (
                "Evaluation performed on 9 synthetic labelled scenarios plus 3 edge-case fixtures "
                "(correlation retry, missing telemetry, and idempotency toggle). "
                "Results reflect local SQLite prototype behaviour, not production exchange traffic."
            ),
            "classification_accuracy": f"{correct_classifications}/{len(LABELLED_FIXTURES)} ({round(correct_classifications / len(LABELLED_FIXTURES) * 100, 1)}%)",
            "false_positives_on_normal_executions": false_positives_on_normal,
            "trace_correlation_correct": correlation_correct,
            "replay_deterministic_identical": replay_deterministic,
            "missing_events_edge_case_safe": missing_events_handled,
            "idempotency_toggle_validated": counterfactual_validated,
            "avg_ingestion_latency_ms": round(sum(ingest_times_ms) / len(ingest_times_ms), 2),
            "avg_investigation_time_ms": round(sum(inv_times_ms) / len(inv_times_ms), 2),
            "avg_replay_time_ms": round(sum(replay_times_ms) / len(replay_times_ms), 2),
            "fixture_results": fixture_results,
        }
        print(json.dumps(output, indent=2))
    finally:
        db.close()
        eng.dispose()
        if tmp_db.exists():
            tmp_db.unlink()


if __name__ == "__main__":
    main()
