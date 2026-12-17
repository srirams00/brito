"""Simple in-memory rate limiter for login endpoints."""

import time
from collections import defaultdict, deque
from threading import Lock

from utils.responses import ApiError


class LoginRateLimiter:
    """Sliding-window attempt limiter keyed by IP + email."""

    def __init__(self, max_attempts: int = 12, window_seconds: int = 300):
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self._attempts: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            queue = self._attempts[key]
            while queue and queue[0] < cutoff:
                queue.popleft()
            if len(queue) >= self.max_attempts:
                raise ApiError(
                    "Too many login attempts. Please wait a few minutes and try again.",
                    429,
                )
            queue.append(now)

    def clear(self, key: str) -> None:
        with self._lock:
            self._attempts.pop(key, None)


login_rate_limiter = LoginRateLimiter()
