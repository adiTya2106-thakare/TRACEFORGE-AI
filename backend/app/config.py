"""Application configuration and safety constants for TRACEFORGE AI."""

from pathlib import Path
from pydantic import BaseModel


BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH = DATA_DIR / "traceforge.db"


class SafetyPolicy(BaseModel):
    """Explicit read-only diagnostic safety posture."""

    read_only_mode: bool = True
    can_place_real_orders: bool = False
    can_modify_positions: bool = False
    can_cancel_orders: bool = False
    can_access_real_exchange: bool = False
    can_auto_modify_bot_config: bool = False
    requires_human_approval_for_changes: bool = True
    sensitive_header_keys: tuple[str, ...] = (
        "authorization",
        "x-api-key",
        "api-key",
        "api_key",
        "api_secret",
        "secret",
        "signature",
        "passphrase",
        "token",
        "cookie",
    )


SAFETY_POLICY = SafetyPolicy()
APP_NAME = "TRACEFORGE AI"
APP_VERSION = "1.0.0-prototype"
APP_TAGLINE = "Every signal has a story. Every execution has evidence. Every failure has an explanation."
DATABASE_URL = f"sqlite:///{DB_PATH.as_posix()}"
