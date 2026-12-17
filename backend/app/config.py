"""Application configuration, database URL resolution, and security settings."""

from __future__ import annotations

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


def normalize_database_url(raw_url: str | None) -> str:
    """Resolve production PostgreSQL URL or fall back to local persistent SQLite."""
    url = (raw_url or "").strip()
    if not url:
        return f"sqlite:///{DB_PATH.as_posix()}"
    if url.startswith("postgres://"):
        return "postgresql+psycopg2://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg2://" + url[len("postgresql://") :]
    return url


DATABASE_URL = normalize_database_url(os.getenv("DATABASE_URL"))
DATABASE_DIALECT = "postgresql" if DATABASE_URL.startswith("postgresql") else "sqlite"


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
        "x-admin-token",
        "api-key",
        "api_key",
        "api_secret",
        "secret",
        "signature",
        "passphrase",
        "token",
        "cookie",
        "gemini_api_key",
        "admin_api_token",
        "delta_testnet_api_key",
        "delta_testnet_api_secret",
    )


SAFETY_POLICY = SafetyPolicy()
APP_NAME = "TRACEFORGE AI"
APP_VERSION = "3.1.0-prod"
APP_TAGLINE = "Every trade has a story. Trace it."

# Official Delta Exchange India endpoints (verified against docs.delta.exchange)
DELTA_INDIA_REST_URL = "https://api.india.delta.exchange"
DELTA_INDIA_WS_URL = "wss://socket.india.delta.exchange"
DELTA_INDIA_PUBLIC_DOC_WS_URL = "wss://public-socket.india.delta.exchange"
DELTA_INDIA_TESTNET_REST_URL = "https://cdn-ind.testnet.deltaex.org"

# Google Gemini SDK configuration (server-side only; never exposed to browser)
DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"


def _reload_env_if_present() -> None:
    if ENV_FILE.exists():
        load_dotenv(dotenv_path=ENV_FILE, override=False)


def get_gemini_config() -> tuple[str, str]:
    """Read GEMINI_API_KEY and GEMINI_MODEL dynamically from environment / backend/.env."""
    _reload_env_if_present()
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    model = (os.getenv("GEMINI_MODEL") or DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL
    return api_key, model


def is_gemini_configured() -> bool:
    api_key, _ = get_gemini_config()
    return bool(api_key)


def get_tradingview_webhook_secret() -> str:
    _reload_env_if_present()
    return (os.getenv("TRADINGVIEW_WEBHOOK_SECRET") or "").strip()


def get_delta_api_credentials() -> tuple[str, str, str]:
    """Read optional Delta Exchange API credentials (env-only; never persisted to DB or logged)."""
    _reload_env_if_present()
    key = (os.getenv("DELTA_API_KEY") or os.getenv("DELTA_TESTNET_API_KEY") or "").strip()
    secret = (os.getenv("DELTA_API_SECRET") or os.getenv("DELTA_TESTNET_API_SECRET") or "").strip()
    default_url = DELTA_INDIA_TESTNET_REST_URL if (
        os.getenv("DELTA_TESTNET_API_KEY") and not os.getenv("DELTA_API_KEY")
    ) else DELTA_INDIA_REST_URL
    base_url = (os.getenv("DELTA_API_BASE_URL") or default_url).strip().rstrip("/")
    return key, secret, base_url


def is_delta_testnet_configured() -> bool:
    _reload_env_if_present()
    return bool(
        (os.getenv("DELTA_TESTNET_API_KEY") or "").strip()
        and (os.getenv("DELTA_TESTNET_API_SECRET") or "").strip()
    )


def is_public_demo_mode() -> bool:
    _reload_env_if_present()
    return (os.getenv("PUBLIC_DEMO_MODE") or "false").strip().lower() in {"1", "true", "yes"}


def get_admin_api_token() -> str:
    _reload_env_if_present()
    return (os.getenv("ADMIN_API_TOKEN") or "").strip()


def get_cors_allowed_origins() -> list[str]:
    _reload_env_if_present()
    raw = (os.getenv("CORS_ALLOWED_ORIGINS") or "").strip()
    defaults = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    if not raw:
        return defaults
    custom = [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]
    return list(dict.fromkeys([*defaults, *custom]))


def get_cors_origin_regex() -> str | None:
    _reload_env_if_present()
    explicit = (os.getenv("CORS_ALLOW_ORIGIN_REGEX") or "").strip()
    if explicit:
        return explicit
    if is_public_demo_mode():
        return r"^https://[a-zA-Z0-9-]+\.vercel\.app$"
    return None


def get_public_rate_limit_rpm() -> int:
    _reload_env_if_present()
    try:
        return max(5, int(os.getenv("PUBLIC_RATE_LIMIT_RPM", "30")))
    except ValueError:
        return 30


def get_gemini_quota_limits() -> tuple[int, int]:
    """Return (rpm_limit, daily_budget) to protect GEMINI_API_KEY in public mode."""
    _reload_env_if_present()
    try:
        rpm = max(1, int(os.getenv("GEMINI_RPM_LIMIT", "12")))
    except ValueError:
        rpm = 12
    try:
        daily = max(1, int(os.getenv("GEMINI_DAILY_BUDGET", "250")))
    except ValueError:
        daily = 250
    return rpm, daily


def is_swagger_enabled() -> bool:
    _reload_env_if_present()
    return (os.getenv("ENABLE_SWAGGER_DOCS") or "true").strip().lower() in {"1", "true", "yes"}
