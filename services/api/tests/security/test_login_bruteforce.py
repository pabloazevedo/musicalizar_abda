"""Força bruta e enumeração no login."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.core.rate_limit import login_throttle

pytestmark = pytest.mark.security

LOGIN = "/api/v1/auth/login"


def _login(client: TestClient, email: str, password: str, ip: str = "203.0.113.10"):
    return client.post(LOGIN, json={"email": email, "password": password}, headers={"X-Real-IP": ip})


def test_account_locked_after_repeated_failures(client: TestClient, teacher_user):
    for _ in range(login_throttle.max_per_account):
        assert _login(client, teacher_user.email, "errada").status_code == 401
    blocked = _login(client, teacher_user.email, "TeacherT1!")
    assert blocked.status_code == 429
    assert blocked.json()["error"]["code"] == "TOO_MANY_ATTEMPTS"
    assert int(blocked.headers["Retry-After"]) > 0


def test_lock_is_per_account_and_case_insensitive(client: TestClient, teacher_user, staff_coord):
    for _ in range(login_throttle.max_per_account):
        _login(client, teacher_user.email.upper(), "errada", ip="203.0.113.20")
    assert _login(client, teacher_user.email, "TeacherT1!", ip="203.0.113.21").status_code == 429
    assert _login(client, staff_coord.email, "CoordTest1!", ip="203.0.113.22").status_code == 200


def test_ip_limit_stops_password_spraying(client: TestClient, staff_coord):
    for i in range(login_throttle.max_per_ip):
        _login(client, f"spray{i}@test.abda", "Senha123!", ip="198.51.100.7")
    assert _login(client, staff_coord.email, "CoordTest1!", ip="198.51.100.7").status_code == 429
    assert _login(client, staff_coord.email, "CoordTest1!", ip="198.51.100.8").status_code == 200


def test_success_resets_account_counter(client: TestClient, teacher_user):
    for _ in range(login_throttle.max_per_account - 1):
        _login(client, teacher_user.email, "errada")
    assert _login(client, teacher_user.email, "TeacherT1!").status_code == 200
    for _ in range(login_throttle.max_per_account - 1):
        assert _login(client, teacher_user.email, "errada").status_code == 401
    assert _login(client, teacher_user.email, "TeacherT1!").status_code == 200


def test_unknown_and_wrong_password_look_identical(client: TestClient, teacher_user):
    unknown = _login(client, "ninguem@test.abda", "Qualquer1!", ip="203.0.113.30")
    wrong = _login(client, teacher_user.email, "Qualquer1!", ip="203.0.113.31")
    assert unknown.status_code == wrong.status_code == 401
    assert unknown.json() == wrong.json()


def test_inactive_user_cannot_login(client: TestClient, db, teacher_user):
    teacher_user.is_active = False
    db.flush()
    res = _login(client, teacher_user.email, "TeacherT1!")
    assert res.status_code == 401
    assert "accessToken" not in res.text
