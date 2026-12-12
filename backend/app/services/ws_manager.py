"""WebSocket connection manager for real-time execution event streaming."""

from __future__ import annotations

import asyncio
import logging
from typing import Any, Optional

from fastapi import WebSocket

logger = logging.getLogger("traceforge.ws")


class EventStreamManager:
    """Tracks connected WebSocket clients and broadcasts newly ingested events."""

    def __init__(self):
        self._connections: set[WebSocket] = set()
        self._loop: Optional[asyncio.AbstractEventLoop] = None

    def set_loop(self, loop: asyncio.AbstractEventLoop):
        self._loop = loop

    @property
    def client_count(self) -> int:
        return len(self._connections)

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self._connections.add(websocket)

    def disconnect(self, websocket: WebSocket):
        self._connections.discard(websocket)

    async def broadcast_json(self, message: dict[str, Any]):
        if not self._connections:
            return
        dead: list[WebSocket] = []
        for ws in list(self._connections):
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self._connections.discard(ws)

    def broadcast_sync(self, message: dict[str, Any]):
        """Schedule a WebSocket broadcast safely from synchronous route/service code."""
        if not self._connections or self._loop is None or self._loop.is_closed():
            return
        try:
            asyncio.run_coroutine_threadsafe(self.broadcast_json(message), self._loop)
        except Exception as exc:
            logger.debug("WebSocket broadcast skipped: %s", type(exc).__name__)


ws_manager = EventStreamManager()
