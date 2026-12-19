"""Limite de tentativas de login (anti força bruta) em memória.

Vale para uma instância da API (deploy atual: um EC2). Com várias réplicas,
mover o estado para Redis/Postgres.
"""

from __future__ import annotations

import math
import os
import threading
import time
from collections import defaultdict, deque

from fastapi import Request


def _env_int(name: str, default: int) -> int:
    try:
        return max(1, int(os.environ.get(name, default)))
    except ValueError:
        return default


class LoginThrottle:
    def __init__(self, *, max_per_account: int, max_per_ip: int, window_seconds: int) -> None:
        self.max_per_account = max_per_account
        self.max_per_ip = max_per_ip
        self.window = window_seconds
        self._failures: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _prune(self, key: str, now: float) -> deque[float]:
        bucket = self._failures[key]
        while bucket and now - bucket[0] >= self.window:
            bucket.popleft()
        return bucket

    def retry_after(self, email: str, ip: str) -> int | None:
        """Segundos até liberar, ou None se pode tentar."""
        now = time.monotonic()
        with self._lock:
            waits = []
            for key, limit in ((f"acct:{email}", self.max_per_account), (f"ip:{ip}", self.max_per_ip)):
                bucket = self._prune(key, now)
                if len(bucket) >= limit:
                    waits.append(self.window - (now - bucket[0]))
        return math.ceil(max(waits)) if waits else None

    def record_failure(self, email: str, ip: str) -> None:
        now = time.monotonic()
        with self._lock:
            self._failures[f"acct:{email}"].append(now)
            self._failures[f"ip:{ip}"].append(now)

    def reset_account(self, email: str) -> None:
        with self._lock:
            self._failures.pop(f"acct:{email}", None)

    def clear(self) -> None:
        with self._lock:
            self._failures.clear()


login_throttle = LoginThrottle(
    max_per_account=_env_int("LOGIN_MAX_FAILURES_PER_ACCOUNT", 5),
    max_per_ip=_env_int("LOGIN_MAX_FAILURES_PER_IP", 20),
    window_seconds=_env_int("LOGIN_FAILURE_WINDOW_SECONDS", 900),
)


def client_ip(request: Request) -> str:
    # nginx sobrescreve X-Real-IP com $remote_addr; a API não é exposta direto em produção
    real_ip = request.headers.get("x-real-ip", "").strip()
    if real_ip:
        return real_ip
    return request.client.host if request.client else "unknown"
