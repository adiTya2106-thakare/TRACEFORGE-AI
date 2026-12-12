"""Application configuration and safety constants for TRACEFORGE AI."""

import os
from pathlib import Path
from dotenv import load_dotenv
from pydantic import BaseModel


BASE_DIR = Path(__file__).resolve().parent.parent
ENV_FILE = BASE_DIR / ".env"
if ENV_FILE.exists():
    load_dotenv(dotenv_path=ENV_FILE, override=False)

DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH = Path(os.getenv("TRACEFORGE_DB_PATH", str(DATA_DIR / "traceforge.db")))
DB_PATH.parent.mkdir(parents=True, exist_ok=True)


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
        "x-webhook-secret",
        "api-key",
        "api_key",
        "api_secret",
        "secret",
        "signature",
        "passphrase",
        "token",
        "cookie",
        "gemini_api_key",
        "delta_testnet_api_key",
        "delta_testnet_api_secret",
    )


SAFETY_POLICY = SafetyPolicy()
APP_NAME = "TRACEFORGE AI"
APP_VERSION = "3.0.0-studio"
APP_TAGLINE = "Every trade has a story. Trace it."
DATABASE_URL = f"sqlite:///{DB_PATH.as_posix()}"

# Official Delta Exchange India endpoints (verified against docs.delta.exchange)
DELTA_INDIA_REST_URL = "https://api.india.delta.exchange"
DELTA_INDIA_WS_URL = "wss://socket.india.delta.exchange"
DELTA_INDIA_PUBLIC_DOC_WS_URL = "wss://public-socket.india.delta.exchange"
DELTA_INDIA_TESTNET_REST_URL = "https://cdn-ind.testnet.deltaex.org"

# Google Gemini SDK configuration (server-side only; never exposed to browser)
DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"


def get_gemini_config() -> tuple[str, str]:
    """Read GEMINI_API_KEY and GEMINI_MODEL dynamically from environment / backend/.env."""
    if ENV_FILE.exists():
        load_dotenv(dotenv_path=ENV_FILE, override=False)
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    model = (os.getenv("GEMINI_MODEL") or DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL
    return api_key, model


def is_gemini_configured() -> bool:
    api_key, _ = get_gemini_config()
    return bool(api_key)


def get_tradingview_webhook_secret() -> str:
    if ENV_FILE.exists():
        load_dotenv(dotenv_path=ENV_FILE, override=False)
    return (os.getenv("TRADINGVIEW_WEBHOOK_SECRET") or "").strip()


def is_delta_testnet_configured() -> bool:
    if ENV_FILE.exists():
        load_dotenv(dotenv_path=ENV_FILE, override=False)
    return bool(
        (os.getenv("DELTA_TESTNET_API_KEY") or "").strip()
        and (os.getenv("DELTA_TESTNET_API_SECRET") or "").strip()
    )
