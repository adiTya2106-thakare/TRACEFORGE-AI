"""Persistent diagnostic settings endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import AppSettingsOut, AppSettingsUpdate
from app.services.settings_service import get_or_create_settings, serialize_settings, update_settings

router = APIRouter(prefix="/api/settings", tags=["Settings"])


@router.get("", response_model=AppSettingsOut)
def read_settings(db: Session = Depends(get_db)):
    row = get_or_create_settings(db)
    return serialize_settings(row)


@router.put("", response_model=AppSettingsOut)
def write_settings(patch: AppSettingsUpdate, db: Session = Depends(get_db)):
    return update_settings(db, patch)
