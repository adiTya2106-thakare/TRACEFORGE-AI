"""FastAPI main application for TRACEFORGE AI (REST + WebSocket + Delta India Stream)."""

import asyncio
import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import (
    APP_NAME,
    APP_TAGLINE,
    APP_VERSION,
    get_cors_allowed_origins,
    get_cors_origin_regex,
    is_swagger_enabled,
)
from app.database import SessionLocal, init_db
from app.routers import (
    adapters,
    dashboard,
    delta_guard,
    demo,
    health,
    incidents,
    integrations,
    markets,
    patterns,
    replay,
    reports,
    settings,
    simulations,
    traces,
)
from app.services.delta_market import delta_stream
from app.services.demo_loader import load_demo_data
from app.services.settings_service import get_or_create_settings
from app.services.ws_manager import ws_manager

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("traceforge")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ws_manager.set_loop(asyncio.get_running_loop())
    init_db()
    db = SessionLocal()
    try:
        get_or_create_settings(db)
        res = load_demo_data(db, force_reload=False)
        logger.info("Startup DB check: %s", res.get("message"))
    finally:
        db.close()

    # Start live Delta Exchange India public WebSocket market feed unless disabled in pytest
    if os.getenv("TRACEFORGE_DISABLE_DELTA_WS") != "1":
        await delta_stream.start()
    try:
        yield
    finally:
        await delta_stream.stop()


swagger_enabled = is_swagger_enabled()
app = FastAPI(
    title=APP_NAME,
    version=APP_VERSION,
    description=(
        f"{APP_TAGLINE} — Forensic Intelligence Studio for algorithmic trading execution "
        "observability, root-cause diagnosis, deterministic replay, and Delta India market intelligence."
    ),
    docs_url="/docs" if swagger_enabled else None,
    redoc_url="/redoc" if swagger_enabled else None,
    openapi_url="/openapi.json" if swagger_enabled else None,
    lifespan=lifespan,
)


@app.exception_handler(Exception)
async def _safe_unhandled_exception(_request: Request, exc: Exception):
    logger.error("Unhandled exception (%s)", type(exc).__name__)
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error. Telemetry diagnostics remain read-only."},
    )


app.add_middleware(
    CORSMiddleware,
    allow_origins=get_cors_allowed_origins(),
    allow_origin_regex=get_cors_origin_regex(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(dashboard.router)
app.include_router(markets.router)
app.include_router(integrations.router)
app.include_router(traces.router)
app.include_router(incidents.router)
app.include_router(replay.router)
app.include_router(patterns.router)
app.include_router(reports.router)
app.include_router(simulations.router)
app.include_router(settings.router)
app.include_router(adapters.router)
app.include_router(demo.router)
app.include_router(delta_guard.router)


@app.websocket("/ws/events")
async def websocket_events(websocket: WebSocket):
    """Real-time WebSocket stream of newly ingested events, simulations, and Delta market ticks."""
    await ws_manager.connect(websocket)
    try:
        await websocket.send_json({
            "type": "CONNECTED",
            "message": "TRACEFORGE AI live event & market stream connected",
            "delta_ws": delta_stream.status_summary(),
        })
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_json({"type": "PONG"})
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
    except Exception:
        ws_manager.disconnect(websocket)


@app.get("/")
def root():
    return {
        "product": APP_NAME,
        "version": APP_VERSION,
        "docs": "/docs",
        "health": "/api/health",
        "websocket": "/ws/events",
    }
