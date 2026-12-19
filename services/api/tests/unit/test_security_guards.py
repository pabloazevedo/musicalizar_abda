"""Guardas de configuração e limitador de login (sem banco)."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.core.config import DEFAULT_JWT_SECRET, Settings
from app.core.rate_limit import LoginThrottle
from scripts.seed import account_password_resolver

pytestmark = pytest.mark.unit


def test_production_rejects_default_or_short_jwt_secret():
    with pytest.raises(ValidationError):
        Settings(app_env="production", jwt_access_secret=DEFAULT_JWT_SECRET)
    with pytest.raises(ValidationError):
        Settings(app_env="production", jwt_access_secret="curto")
    assert Settings(app_env="production", jwt_access_secret="x" * 64).is_production


def test_development_allows_default_secret():
    assert not Settings(app_env="development", jwt_access_secret=DEFAULT_JWT_SECRET).is_production


def test_seed_refuses_demo_passwords_in_production(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.delenv("SEED_ACCOUNT_PASSWORD", raising=False)
    with pytest.raises(SystemExit):
        account_password_resolver()
    monkeypatch.setenv("SEED_ACCOUNT_PASSWORD", "curta")
    with pytest.raises(SystemExit):
        account_password_resolver()


def test_seed_password_override_applies_to_all_accounts(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("SEED_ACCOUNT_PASSWORD", "Uma-Senha-Forte-2026")
    resolve = account_password_resolver()
    assert resolve("Coord123!") == resolve("Pedro123!") == "Uma-Senha-Forte-2026"


def test_seed_keeps_demo_passwords_outside_production(monkeypatch):
    monkeypatch.delenv("APP_ENV", raising=False)
    monkeypatch.delenv("SEED_ACCOUNT_PASSWORD", raising=False)
    assert account_password_resolver()("Coord123!") == "Coord123!"


def test_throttle_window_expires(monkeypatch):
    clock = [1000.0]
    monkeypatch.setattr("app.core.rate_limit.time.monotonic", lambda: clock[0])
    throttle = LoginThrottle(max_per_account=2, max_per_ip=10, window_seconds=60)
    throttle.record_failure("a@x", "1.1.1.1")
    throttle.record_failure("a@x", "1.1.1.1")
    assert throttle.retry_after("a@x", "2.2.2.2") == 60
    clock[0] += 61
    assert throttle.retry_after("a@x", "2.2.2.2") is None
