"""Production security helpers: admin-route protection, IP rate limiting, and Gemini quota guard."""

from __future__ import annotations

import hmac
import os
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timezone

from fastapi import HTTPException, Request

from app.config import (
    get_admin_api_token,
    get_gemini_quota_limits,
    get_public_rate_limit_rpm,
    is_public_demo_mode,
)


def _client_ip(request: Request) -> str:
    forwarded = (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
    if forwarded:
        return forwarded
    return request.client.host if request.client else "unknown"


class SlidingWindowRateLimiter:
    """Thread-safe in-memory per-IP rate limiter for public compute/AI/webhook routes."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str, limit_per_minute: int) -> None:
        if os.getenv("TRACEFORGE_DISABLE_RATE_LIMIT") == "1" or os.getenv("PYTEST_CURRENT_TEST"):
            return
        now = time.monotonic()
        cutoff = now - 60.0
        with self._lock:
            q = self._buckets[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= limit_per_minute:
                raise HTTPException(
                    status_code=429,
                    detail="Rate limit exceeded for public endpoint. Please wait up to 60 seconds.",
                )
            q.append(now)


rate_limiter = SlidingWindowRateLimiter()


def enforce_rate_limit(scope: str, multiplier: int = 1):
    """Return a FastAPI dependency enforcing per-IP sliding window limits."""

    def _dep(request: Request) -> None:
        rpm = max(1, get_public_rate_limit_rpm() // max(1, multiplier))
        ip = _client_ip(request)
        rate_limiter.check(f"{scope}:{ip}", rpm)

    return _dep


def require_admin_access(request: Request) -> None:
    """Protect destructive or global-config routes when PUBLIC_DEMO_MODE or ADMIN_API_TOKEN is enabled.

    In local single-developer mode (PUBLIC_DEMO_MODE=false and no ADMIN_API_TOKEN configured),
    all demo/settings workflows remain accessible seamlessly.
    """
    expected = get_admin_api_token()
    public_mode = is_public_demo_mode()

    if not public_mode and not expected:
        return

    supplied = (request.headers.get("x-admin-token") or "").strip()
    if expected and supplied and hmac.compare_digest(supplied, expected):
        return

    if public_mode and not expected:
        raise HTTPException(
            status_code=403,
            detail="Action disabled in Public Judge Demo Mode to protect shared demonstration state.",
        )

    raise HTTPException(
        status_code=403,
        detail="Administrative action requires a valid X-Admin-Token header.",
    )


class GeminiQuotaGuard:
    """Protects server-side GEMINI_API_KEY from exhaustion under public internet traffic."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._minute_calls: deque[float] = deque()
        self._day_key: str = ""
        self._day_count: int = 0

    def allow_call(self) -> tuple[bool, str]:
        if os.getenv("PYTEST_CURRENT_TEST"):
            return True, "test"
        rpm_limit, daily_budget = get_gemini_quota_limits()
        now = time.monotonic()
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")

        with self._lock:
            if self._day_key != today:
                self._day_key = today
                self._day_count = 0

            cutoff = now - 60.0
            while self._minute_calls and self._minute_calls[0] < cutoff:
                self._minute_calls.popleft()

            if self._day_count >= daily_budget:
                return False, "daily_budget_reached"
            if len(self._minute_calls) >= rpm_limit:
                return False, "minute_rpm_guard"

            self._minute_calls.append(now)
            self._day_count += 1
            return True, "ok"


gemini_quota_guard = GeminiQuotaGuard()
