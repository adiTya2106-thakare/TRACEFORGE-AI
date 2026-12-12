"""Pydantic v2 schemas for TRACEFORGE AI API requests and responses."""

from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


FaultDomain = Literal[
    "SIGNAL",
    "NETWORK",
    "AUTH",
    "EXCHANGE",
    "LIQUIDITY",
    "DUPLICATE_EXECUTION",
    "UNKNOWN",
    "NO_INCIDENT",
]

EvidenceCategory = Literal[
    "OBSERVED FACT",
    "RULE-BASED FINDING",
    "AI-GENERATED EXPLANATION",
    "SIMULATED COUNTERFACTUAL",
]


class EventIngestRequest(BaseModel):
    trace_id: Optional[str] = Field(
        default=None,
        description="Optional existing trace_id (trc_delta_...). If omitted, correlation engine matches or creates one.",
    )
    event_id: Optional[str] = Field(
        default=None,
        description="Optional idempotent event_id. Duplicate event_id within a trace is safely deduplicated.",
    )
    event_type: str = Field(..., min_length=2, max_length=64)
    bot_id: str = Field(..., min_length=2, max_length=64)
    instrument: str = Field(..., min_length=2, max_length=64)
    strategy_name: Optional[str] = Field(default="Simulated_TV_Strategy", max_length=128)
    expected_side: Optional[str] = Field(default="BUY", max_length=16)
    expected_qty: Optional[float] = Field(default=1.0, ge=0.0)
    order_id: Optional[str] = Field(default=None, max_length=64)
    event_timestamp: Optional[datetime] = None
    timestamp_precision: str = Field(default="millisecond", max_length=32)
    is_simulated_timestamp: bool = True
    source: str = Field(..., min_length=2, max_length=64)
    payload: dict[str, Any] = Field(default_factory=dict)
    status: str = Field(default="SUCCESS", max_length=32)
    correlation_info: dict[str, Any] = Field(default_factory=dict)
    related_event_ids: list[str] = Field(default_factory=list)
    evidence_summary: Optional[str] = ""


class ExecutionEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    trace_id: str
    event_id: str
    event_type: str
    sequence_index: int
    bot_id: str
    instrument: str
    order_id: Optional[str] = None
    event_timestamp: datetime
    timestamp_precision: str
    is_simulated_timestamp: bool
    source: str
    payload_hash: str
    sanitized_payload: dict[str, Any]
    status: str
    correlation_info: dict[str, Any]
    related_event_ids: list[str]
    evidence_summary: str


class EvidenceItem(BaseModel):
    label: EvidenceCategory
    title: str
    detail: str
    event_id: Optional[str] = None
    timestamp: Optional[str] = None
    payload_hash: Optional[str] = None


class InvestigationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    investigation_id: str
    trace_id: str
    incident_id: Optional[str] = None
    fault_domain: str
    what_happened: str
    expected_behavior: str
    actual_behavior: str
    deviation_point: str
    deviation_event_id: Optional[str] = None
    likely_root_cause: str
    evidence_items: list[dict[str, Any]]
    confidence_score: float
    confidence_label: str
    confidence_justification: str
    ai_explanation: str
    recommended_action: str
    human_review_required: bool
    human_review_status: str
    data_limitations: list[str]
    created_at: datetime


class IncidentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    incident_id: str
    trace_id: str
    title: str
    category: str
    severity: str
    status: str
    bot_id: str
    instrument: str
    summary: str
    is_featured: bool
    detected_at: datetime


class IncidentDetailOut(IncidentOut):
    trace: Optional["TraceSummaryOut"] = None
    investigation: Optional[InvestigationOut] = None


class TraceSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    trace_id: str
    bot_id: str
    instrument: str
    strategy_name: str
    expected_side: str
    expected_qty: float
    observed_qty: float
    expected_order_count: int
    observed_order_count: int
    execution_result: str
    status: str
    is_simulated: bool
    scenario_key: Optional[str] = None
    started_at: datetime
    completed_at: Optional[datetime] = None
    event_count: int = 0
    incident_count: int = 0
    latest_event_type: Optional[str] = None


class TraceDetailOut(TraceSummaryOut):
    events: list[ExecutionEventOut] = Field(default_factory=list)
    incidents: list[IncidentOut] = Field(default_factory=list)
    latest_investigation: Optional[InvestigationOut] = None


class PaginatedTracesOut(BaseModel):
    items: list[TraceSummaryOut]
    total: int
    page: int
    page_size: int
    total_pages: int


class IngestResponseOut(BaseModel):
    trace_id: str
    event_id: str
    deduplicated: bool
    correlation_reason: str
    trace: TraceSummaryOut


class TimelineEventNode(BaseModel):
    event_id: str
    event_type: str
    sequence_index: int
    source: str
    status: str
    event_timestamp: datetime
    utc_display: str
    timestamp_precision: str
    is_simulated_timestamp: bool
    elapsed_from_prev_ms: Optional[float] = None
    elapsed_from_start_ms: Optional[float] = None
    order_id: Optional[str] = None
    payload_hash: str
    sanitized_payload: dict[str, Any]
    correlation_info: dict[str, Any]
    related_event_ids: list[str]
    evidence_summary: str
    is_deviation_point: bool = False
    deviation_reason: Optional[str] = None


class TimelineWarning(BaseModel):
    code: str
    severity: str
    message: str
    affected_event_ids: list[str] = Field(default_factory=list)


class TimelineOut(BaseModel):
    trace_id: str
    instrument: str
    bot_id: str
    execution_result: str
    total_events: int
    total_duration_ms: Optional[float] = None
    first_deviation_event_id: Optional[str] = None
    warnings: list[TimelineWarning] = Field(default_factory=list)
    events: list[TimelineEventNode] = Field(default_factory=list)


class ReplayOut(BaseModel):
    session_id: str
    trace_id: str
    instrument: str
    bot_id: str
    execution_result: str
    counterfactual_title: str
    counterfactual_description: str
    original_events: list[dict[str, Any]]
    counterfactual_events: list[dict[str, Any]]
    simulated_orderbook: dict[str, Any]
    outcome_comparison: dict[str, Any]
    disclaimer: str


class PatternOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    pattern_id: str
    pattern_type: str
    title: str
    description: str
    affected_trace_count: int
    affected_trace_ids: list[str]
    affected_bot_ids: list[str]
    severity: str
    recommendation: str
    evidence_note: str
    updated_at: datetime


class PatternIntelligenceOut(BaseModel):
    total_traces_analyzed: int
    total_incidents_analyzed: int
    dataset_adequacy_note: str
    category_counts: list[dict[str, Any]]
    time_distribution: list[dict[str, Any]]
    bot_breakdown: list[dict[str, Any]]
    patterns: list[PatternOut]


class ReportSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    report_id: str
    trace_id: str
    incident_id: Optional[str] = None
    investigation_id: Optional[str] = None
    title: str
    incident_category: str
    instrument: str
    bot_id: str
    human_review_status: str
    generated_at: datetime


class ReportDetailOut(ReportSummaryOut):
    report_payload: dict[str, Any]


class DashboardSummaryOut(BaseModel):
    metrics: dict[str, int]
    category_distribution: list[dict[str, Any]]
    severity_distribution: list[dict[str, Any]]
    events_over_time: list[dict[str, Any]]
    incident_trends: list[dict[str, Any]]
    recent_activity: list[dict[str, Any]]
    featured_incident: Optional[IncidentDetailOut] = None


class HumanReviewUpdateRequest(BaseModel):
    human_review_status: Literal["PENDING_REVIEW", "APPROVED", "DISMISSED"]
