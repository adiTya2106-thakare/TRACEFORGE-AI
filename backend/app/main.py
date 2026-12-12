"""FastAPI main application for TRACEFORGE AI."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import APP_NAME, APP_TAGLINE, APP_VERSION
from app.database import SessionLocal, init_db
from app.routers import dashboard, demo, health, incidents, patterns, replay, reports, traces
from app.services.demo_loader import load_demo_data

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("traceforge")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    db = SessionLocal()
    try:
        res = load_demo_data(db, force_reload=False)
        logger.info("Startup DB check: %s", res.get("message"))
    finally:
        db.close()
    yield


app = FastAPI(
    title=APP_NAME,
    version=APP_VERSION,
    description=(
        f"{APP_TAGLINE} — Read-only algorithmic trading execution observability "
        "and forensic incident investigation prototype."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(dashboard.router)
app.include_router(traces.router)
app.include_router(incidents.router)
app.include_router(replay.router)
app.include_router(patterns.router)
app.include_router(reports.router)
app.include_router(demo.router)


@app.get("/")
def root():
    return {
        "product": APP_NAME,
        "version": APP_VERSION,
        "docs": "/docs",
        "health": "/api/health",
    }
