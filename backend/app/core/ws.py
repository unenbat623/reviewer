"""In-process notification hub for WebSocket pushes.

Sync request handlers (threadpool) signal the event loop via
call_soon_threadsafe; the small delay lets the surrounding transaction commit
before connected clients re-fetch their unread count. Multi-instance
deployments swap this for Redis pub/sub behind the same interface.
"""

import asyncio


class NotificationHub:
    def __init__(self) -> None:
        self.loop: asyncio.AbstractEventLoop | None = None
        self._conns: dict[str, set[asyncio.Queue]] = {}

    def register(self, user_id: str, q: asyncio.Queue) -> None:
        self._conns.setdefault(user_id, set()).add(q)

    def unregister(self, user_id: str, q: asyncio.Queue) -> None:
        queues = self._conns.get(user_id)
        if queues:
            queues.discard(q)
            if not queues:
                self._conns.pop(user_id, None)

    def push(self, user_id: str) -> None:
        """Safe to call from any thread; no-op when the user has no sockets."""
        loop = self.loop
        if loop is None or user_id not in self._conns:
            return

        def _signal() -> None:
            for q in self._conns.get(user_id, set()):
                q.put_nowait(True)

        loop.call_soon_threadsafe(lambda: loop.call_later(0.3, _signal))


hub = NotificationHub()
