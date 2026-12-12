"""Persistent diagnostic settings service."""

from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.config import get_gemini_config, is_gemini_configured
from app.models import AppSettings
from app.schemas import AppSettingsOut, AppSettingsUpdate


def get_or_create_settings(db: Session) -> AppSettings:
    row = db.query(AppSettings).filter(AppSettings.id == 1).first()
    if row is None:
        default_mode = "GEMINI_EVIDENCE_GROUNDED" if is_gemini_configured() else "DETERMINISTIC_FALLBACK"
        row = AppSettings(
            id=1,
            investigation_mode=default_mode,
            idempotency_window_sec=30,
            latency_warning_threshold_ms=2000,
            slippage_warning_bps=25.0,
            judge_demo_mode=False,
        )
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


def serialize_settings(row: AppSettings) -> AppSettingsOut:
    _, model_name = get_gemini_config()
    configured = is_gemini_configured()
    effective_mode = row.investigation_mode
    if effective_mode in {"GEMINI_EVIDENCE_GROUNDED", "EVIDENCE_CONSTRAINED_AI"} and not configured:
        effective_mode = "DETERMINISTIC_FALLBACK"
    return AppSettingsOut(
        investigation_mode=effective_mode,
        idempotency_window_sec=row.idempotency_window_sec,
        latency_warning_threshold_ms=row.latency_warning_threshold_ms,
        slippage_warning_bps=row.slippage_warning_bps,
        judge_demo_mode=row.judge_demo_mode,
        llm_adapter_available=configured,
        gemini_configured=configured,
        gemini_model=model_name,
        updated_at=row.updated_at,
    )


def update_settings(db: Session, patch: AppSettingsUpdate) -> AppSettingsOut:
    row = get_or_create_settings(db)
    configured = is_gemini_configured()
    if patch.investigation_mode is not None:
        if patch.investigation_mode in {"GEMINI_EVIDENCE_GROUNDED", "EVIDENCE_CONSTRAINED_AI"}:
            row.investigation_mode = "GEMINI_EVIDENCE_GROUNDED" if configured else "DETERMINISTIC_FALLBACK"
        else:
            row.investigation_mode = patch.investigation_mode
    if patch.idempotency_window_sec is not None:
        row.idempotency_window_sec = patch.idempotency_window_sec
    if patch.latency_warning_threshold_ms is not None:
        row.latency_warning_threshold_ms = patch.latency_warning_threshold_ms
    if patch.slippage_warning_bps is not None:
        row.slippage_warning_bps = patch.slippage_warning_bps
    if patch.judge_demo_mode is not None:
        row.judge_demo_mode = patch.judge_demo_mode
    row.updated_at = datetime.now(timezone.utc)
    db.add(row)
    db.commit()
    db.refresh(row)
    return serialize_settings(row)
