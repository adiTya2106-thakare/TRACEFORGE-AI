"""SQLAlchemy ORM models for TRACEFORGE AI."""

from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class Trace(Base):
    __tablename__ = "traces"

    id = Column(Integer, primary_key=True, index=True)
    trace_id = Column(String(64), unique=True, nullable=False, index=True)
    bot_id = Column(String(64), nullable=False, index=True)
    instrument = Column(String(64), nullable=False, index=True)
    strategy_name = Column(String(128), nullable=False, default="Simulated_TV_Strategy")
    expected_side = Column(String(16), nullable=False, default="BUY")
    expected_qty = Column(Float, nullable=False, default=1.0)
    observed_qty = Column(Float, nullable=False, default=0.0)
    expected_order_count = Column(Integer, nullable=False, default=1)
    observed_order_count = Column(Integer, nullable=False, default=0)
    execution_result = Column(String(64), nullable=False, default="PENDING", index=True)
    status = Column(String(32), nullable=False, default="ACTIVE", index=True)
    is_simulated = Column(Boolean, nullable=False, default=True)
    scenario_key = Column(String(64), nullable=True, index=True)
    started_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    events = relationship(
        "ExecutionEvent",
        back_populates="trace",
        cascade="all, delete-orphan",
        order_by="ExecutionEvent.event_timestamp.asc(), ExecutionEvent.sequence_index.asc()",
    )
    webhook_deliveries = relationship(
        "WebhookDelivery",
        back_populates="trace",
        cascade="all, delete-orphan",
    )
    simulated_orders = relationship(
        "SimulatedOrder",
        back_populates="trace",
        cascade="all, delete-orphan",
    )
    incidents = relationship(
        "Incident",
        back_populates="trace",
        cascade="all, delete-orphan",
    )
    investigations = relationship(
        "InvestigationResult",
        back_populates="trace",
        cascade="all, delete-orphan",
    )
    replays = relationship(
        "ReplaySession",
        back_populates="trace",
        cascade="all, delete-orphan",
    )
    reports = relationship(
        "Report",
        back_populates="trace",
        cascade="all, delete-orphan",
    )


class ExecutionEvent(Base):
    __tablename__ = "execution_events"

    id = Column(Integer, primary_key=True, index=True)
    trace_id = Column(
        String(64),
        ForeignKey("traces.trace_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    event_id = Column(String(64), unique=True, nullable=False, index=True)
    event_type = Column(String(64), nullable=False, index=True)
    sequence_index = Column(Integer, nullable=False, default=0)
    branch_id = Column(String(64), nullable=False, default="main")
    bot_id = Column(String(64), nullable=False, index=True)
    instrument = Column(String(64), nullable=False, index=True)
    order_id = Column(String(64), nullable=True, index=True)
    event_timestamp = Column(DateTime(timezone=True), nullable=False, index=True)
    timestamp_precision = Column(String(32), nullable=False, default="millisecond")
    is_simulated_timestamp = Column(Boolean, nullable=False, default=True)
    source = Column(String(64), nullable=False)
    payload_hash = Column(String(128), nullable=False, index=True)
    sanitized_payload = Column(JSON, nullable=False, default=dict)
    status = Column(String(32), nullable=False, default="SUCCESS")
    correlation_info = Column(JSON, nullable=False, default=dict)
    related_event_ids = Column(JSON, nullable=False, default=list)
    evidence_summary = Column(Text, nullable=False, default="")

    trace = relationship("Trace", back_populates="events")


class WebhookDelivery(Base):
    __tablename__ = "webhook_deliveries"

    id = Column(Integer, primary_key=True, index=True)
    delivery_id = Column(String(64), unique=True, nullable=False, index=True)
    trace_id = Column(
        String(64),
        ForeignKey("traces.trace_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    event_id = Column(String(64), nullable=False, index=True)
    attempt_number = Column(Integer, nullable=False, default=1)
    payload_hash = Column(String(128), nullable=False, index=True)
    ack_latency_ms = Column(Float, nullable=True)
    deduplicated = Column(Boolean, nullable=False, default=False)
    status = Column(String(32), nullable=False, default="RECEIVED")
    received_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    trace = relationship("Trace", back_populates="webhook_deliveries")


class SimulatedOrder(Base):
    __tablename__ = "simulated_orders"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(String(64), unique=True, nullable=False, index=True)
    trace_id = Column(
        String(64),
        ForeignKey("traces.trace_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    client_order_id = Column(String(64), nullable=True)
    instrument = Column(String(64), nullable=False)
    side = Column(String(16), nullable=False)
    requested_qty = Column(Float, nullable=False, default=0.0)
    filled_qty = Column(Float, nullable=False, default=0.0)
    limit_price = Column(Float, nullable=True)
    avg_fill_price = Column(Float, nullable=True)
    status = Column(String(32), nullable=False, default="SUBMITTED")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    trace = relationship("Trace", back_populates="simulated_orders")


class Incident(Base):
    __tablename__ = "incidents"

    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(String(64), unique=True, nullable=False, index=True)
    trace_id = Column(
        String(64),
        ForeignKey("traces.trace_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title = Column(String(200), nullable=False)
    category = Column(String(64), nullable=False, index=True)
    severity = Column(String(32), nullable=False, index=True)
    status = Column(String(32), nullable=False, default="OPEN", index=True)
    bot_id = Column(String(64), nullable=False, index=True)
    instrument = Column(String(64), nullable=False, index=True)
    summary = Column(Text, nullable=False)
    is_featured = Column(Boolean, nullable=False, default=False)
    detected_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    trace = relationship("Trace", back_populates="incidents")
    investigations = relationship(
        "InvestigationResult",
        back_populates="incident",
        cascade="all, delete-orphan",
    )


class InvestigationResult(Base):
    __tablename__ = "investigation_results"

    id = Column(Integer, primary_key=True, index=True)
    investigation_id = Column(String(64), unique=True, nullable=False, index=True)
    trace_id = Column(
        String(64),
        ForeignKey("traces.trace_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    incident_id = Column(
        String(64),
        ForeignKey("incidents.incident_id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    fault_domain = Column(String(64), nullable=False, index=True)
    investigation_mode = Column(String(64), nullable=False, default="DETERMINISTIC_RULES_ONLY")
    what_happened = Column(Text, nullable=False)
    expected_behavior = Column(Text, nullable=False)
    actual_behavior = Column(Text, nullable=False)
    deviation_point = Column(Text, nullable=False)
    deviation_event_id = Column(String(64), nullable=True)
    likely_root_cause = Column(Text, nullable=False)
    evidence_items = Column(JSON, nullable=False, default=list)
    supporting_event_ids = Column(JSON, nullable=False, default=list)
    alternative_explanations = Column(JSON, nullable=False, default=list)
    missing_evidence = Column(JSON, nullable=False, default=list)
    evidence_strength = Column(String(32), nullable=False, default="MODERATE")
    evidence_strength_criteria = Column(JSON, nullable=False, default=list)
    confidence_score = Column(Float, nullable=False, default=0.0)
    confidence_label = Column(String(32), nullable=False, default="MEDIUM")
    confidence_justification = Column(Text, nullable=False)
    ai_explanation = Column(Text, nullable=False)
    recommended_action = Column(Text, nullable=False)
    human_review_required = Column(Boolean, nullable=False, default=True)
    human_review_status = Column(String(32), nullable=False, default="PENDING_REVIEW")
    data_limitations = Column(JSON, nullable=False, default=list)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    trace = relationship("Trace", back_populates="investigations")
    incident = relationship("Incident", back_populates="investigations")
    evidence_refs = relationship(
        "EvidenceReference",
        back_populates="investigation",
        cascade="all, delete-orphan",
    )


class EvidenceReference(Base):
    __tablename__ = "evidence_references"

    id = Column(Integer, primary_key=True, index=True)
    reference_id = Column(String(64), unique=True, nullable=False, index=True)
    investigation_id = Column(
        String(64),
        ForeignKey("investigation_results.investigation_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    event_id = Column(String(64), nullable=True, index=True)
    label = Column(String(64), nullable=False)
    title = Column(String(200), nullable=False)
    detail = Column(Text, nullable=False)
    payload_hash = Column(String(128), nullable=True)
    event_timestamp = Column(String(64), nullable=True)

    investigation = relationship("InvestigationResult", back_populates="evidence_refs")


class ReplaySession(Base):
    __tablename__ = "replay_sessions"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(String(64), unique=True, nullable=False, index=True)
    trace_id = Column(
        String(64),
        ForeignKey("traces.trace_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    counterfactual_title = Column(String(200), nullable=False)
    counterfactual_description = Column(Text, nullable=False)
    original_events_snapshot = Column(JSON, nullable=False, default=list)
    counterfactual_events = Column(JSON, nullable=False, default=list)
    simulated_orderbook = Column(JSON, nullable=False, default=dict)
    outcome_comparison = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    trace = relationship("Trace", back_populates="replays")


class Report(Base):
    __tablename__ = "reports"

    id = Column(Integer, primary_key=True, index=True)
    report_id = Column(String(64), unique=True, nullable=False, index=True)
    trace_id = Column(
        String(64),
        ForeignKey("traces.trace_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    incident_id = Column(String(64), nullable=True)
    investigation_id = Column(String(64), nullable=True)
    title = Column(String(200), nullable=False)
    incident_category = Column(String(64), nullable=False)
    instrument = Column(String(64), nullable=False)
    bot_id = Column(String(64), nullable=False)
    report_payload = Column(JSON, nullable=False, default=dict)
    human_review_status = Column(String(32), nullable=False, default="PENDING_REVIEW")
    generated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    trace = relationship("Trace", back_populates="reports")


class PatternRecord(Base):
    __tablename__ = "pattern_records"

    id = Column(Integer, primary_key=True, index=True)
    pattern_id = Column(String(64), unique=True, nullable=False, index=True)
    pattern_type = Column(String(64), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    affected_trace_count = Column(Integer, nullable=False, default=0)
    affected_trace_ids = Column(JSON, nullable=False, default=list)
    affected_bot_ids = Column(JSON, nullable=False, default=list)
    severity = Column(String(32), nullable=False, default="MEDIUM")
    recommendation = Column(Text, nullable=False)
    evidence_note = Column(Text, nullable=False)
    first_observed_at = Column(DateTime(timezone=True), nullable=True)
    most_recent_at = Column(DateTime(timezone=True), nullable=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)


class AppSettings(Base):
    __tablename__ = "app_settings"

    id = Column(Integer, primary_key=True, default=1)
    investigation_mode = Column(String(64), nullable=False, default="DETERMINISTIC_RULES_ONLY")
    idempotency_window_sec = Column(Integer, nullable=False, default=30)
    latency_warning_threshold_ms = Column(Integer, nullable=False, default=2000)
    slippage_warning_bps = Column(Float, nullable=False, default=25.0)
    judge_demo_mode = Column(Boolean, nullable=False, default=False)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)


class MarketSnapshot(Base):
    __tablename__ = "market_snapshots"

    id = Column(Integer, primary_key=True, index=True)
    snapshot_id = Column(String(64), unique=True, nullable=False, index=True)
    symbol = Column(String(32), nullable=False, index=True)
    source_env = Column(String(64), nullable=False, default="delta_india_live")
    last_price = Column(Float, nullable=True)
    mark_price = Column(Float, nullable=True)
    price_change_24h_pct = Column(Float, nullable=True)
    best_bid = Column(Float, nullable=True)
    best_ask = Column(Float, nullable=True)
    spread = Column(Float, nullable=True)
    volume_24h = Column(Float, nullable=True)
    bids_json = Column(JSON, nullable=False, default=list)
    asks_json = Column(JSON, nullable=False, default=list)
    recent_trades_json = Column(JSON, nullable=False, default=list)
    latency_ms = Column(Float, nullable=True)
    exchange_timestamp = Column(String(64), nullable=True)
    is_live = Column(Boolean, nullable=False, default=True)
    captured_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)


class TradingViewAlertLog(Base):
    __tablename__ = "tv_alert_logs"

    id = Column(Integer, primary_key=True, index=True)
    alert_id = Column(String(64), unique=True, nullable=False, index=True)
    trace_id = Column(String(64), nullable=True, index=True)
    signal_id = Column(String(64), nullable=True, index=True)
    symbol = Column(String(32), nullable=False)
    action = Column(String(16), nullable=False)
    qty = Column(Float, nullable=False, default=1.0)
    price = Column(Float, nullable=True)
    source_mode = Column(String(32), nullable=False, default="local_test")
    source_ip = Column(String(64), nullable=True)
    validation_status = Column(String(32), nullable=False, default="ACCEPTED")
    error_detail = Column(Text, nullable=True)
    sanitized_payload = Column(JSON, nullable=False, default=dict)
    received_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)


class IntegrationEventLog(Base):
    __tablename__ = "integration_event_logs"

    id = Column(Integer, primary_key=True, index=True)
    log_id = Column(String(64), unique=True, nullable=False, index=True)
    integration_name = Column(String(64), nullable=False, index=True)
    status = Column(String(32), nullable=False)
    latency_ms = Column(Float, nullable=True)
    message = Column(Text, nullable=False)
    detail = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
