"""Integração: configuração do WhatsApp e efeito no worker."""

from __future__ import annotations

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import AuditLog, MessageJob, MessageJobStatus, User, WhatsAppSettings
from app.services import whatsapp
from app.services.whatsapp import create_skipped_or_pending
from app.services.whatsapp_settings import run_worker_cycle
from tests.conftest import auth_header

pytestmark = pytest.mark.integration

URL = "/api/v1/settings/whatsapp"
SECRET = "credencial-de-teste-" + "x" * 10 + "9876"
CLOUD = {
    "provider": "cloud",
    "phoneNumberId": "1234567890",
    "accessToken": SECRET,
    "templateName": "aviso_escola",
}


@pytest.fixture(autouse=True)
def clean(db: Session):
    db.execute(delete(WhatsAppSettings))
    db.execute(delete(MessageJob))
    db.flush()


@pytest.fixture()
def coord(client: TestClient, staff_coord: User) -> dict[str, str]:
    return auth_header(client, staff_coord.email, "CoordTest1!")


@pytest.fixture()
def meta(monkeypatch):
    calls: list[httpx.Request] = []
    state = {"response": None}

    def handler(request: httpx.Request):
        calls.append(request)
        if state["response"] is not None:
            return state["response"]
        if request.method == "GET":
            return httpx.Response(
                200, json={"display_phone_number": "+55 11 3000-0000", "verified_name": "Abda", "quality_rating": "GREEN"}
            )
        return httpx.Response(200, json={"messages": [{"id": "wamid.ok"}]})

    monkeypatch.setattr(whatsapp, "http_transport", httpx.MockTransport(handler))
    return calls, state


def _job(db: Session) -> MessageJob:
    return create_skipped_or_pending(db, notice_id=None, to_phone_e164="+5511987654321", text="T\n\nC", skip=False)


def test_default_is_simulation(client: TestClient, db: Session, coord):
    data = client.get(URL, headers=coord).json()["data"]
    assert (data["provider"], data["hasAccessToken"], data["source"]) == ("fake", False, "default")
    job = _job(db)
    assert run_worker_cycle(db) == 1
    assert job.provider_message_id.startswith("fake-")


def test_token_is_encrypted_and_never_returned(client: TestClient, db: Session, coord, staff_coord: User):
    res = client.put(URL, headers=coord, json=CLOUD)
    assert res.status_code == 200, res.text
    assert SECRET not in res.text
    data = res.json()["data"]
    assert data["hasAccessToken"] and data["accessTokenHint"] == "9876"
    assert data["updatedBy"] == "Coord Teste"
    assert SECRET not in db.get(WhatsAppSettings, 1).access_token_encrypted

    audit = db.scalar(
        select(AuditLog).where(AuditLog.actor_user_id == staff_coord.id, AuditLog.action == "settings.whatsapp.update")
    )
    assert "accessToken" in audit.meta["changedFields"]
    assert SECRET not in str(audit.meta)

    kept = client.put(URL, headers=coord, json={**CLOUD, "accessToken": "", "templateParams": 1})
    assert kept.json()["data"]["accessTokenHint"] == "9876"


@pytest.mark.parametrize("field", ["phoneNumberId", "accessToken", "templateName"])
def test_cloud_requires_fields(client: TestClient, coord, field):
    res = client.put(URL, headers=coord, json={**CLOUD, field: None})
    assert res.status_code == 422
    assert res.json()["error"]["details"][0]["loc"] == ["body", field]


@pytest.mark.parametrize(
    "override",
    [{"provider": "outro"}, {"phoneNumberId": "../me"}, {"apiVersion": "v27.0/x"}, {"accessToken": "com espaço " + SECRET}],
)
def test_invalid_input_does_not_echo_token(client: TestClient, coord, override):
    res = client.put(URL, headers=coord, json={**CLOUD, **override})
    assert res.status_code == 422
    assert SECRET not in res.text


def test_worker_follows_saved_settings(client: TestClient, db: Session, coord, meta):
    calls, state = meta
    simulated = _job(db)
    client.put(URL, headers=coord, json={**CLOUD, "sendingEnabled": False})
    db.refresh(simulated)
    assert simulated.status == MessageJobStatus.SKIPPED

    job = _job(db)
    assert run_worker_cycle(db) == 0
    assert client.get("/api/v1/notices/channel", headers=coord).json()["data"] == {"mode": "cloud", "paused": True}

    client.put(URL, headers=coord, json={**CLOUD, "sendingEnabled": True})
    assert run_worker_cycle(db) == 1
    assert job.provider_message_id == "wamid.ok"
    assert len(calls) == 1

    state["response"] = httpx.Response(401, json={"error": {"code": 190}})
    failed = _job(db)
    run_worker_cycle(db)
    assert (failed.status, failed.attempts) == (MessageJobStatus.FAILED, 1)
    queue = client.get(URL, headers=coord).json()["data"]["queue"]
    assert (queue["sentLast7Days"], queue["failedLast7Days"]) == (1, 1)
    assert "Token" in queue["lastError"]["message"]


def test_check_and_test_message_work_before_going_live(client: TestClient, coord, meta):
    calls, state = meta
    assert client.post(f"{URL}/check", headers=coord).status_code == 409

    saved = client.put(URL, headers=coord, json={**CLOUD, "provider": "fake"}).json()["data"]
    checked = client.post(f"{URL}/check", headers=coord).json()["data"]
    assert checked["lastCheck"]["ok"] is True
    assert "Abda" in checked["lastCheck"]["detail"]
    assert checked["updatedAt"] == saved["updatedAt"]

    sent = client.post(f"{URL}/test-message", headers=coord, json={"phoneE164": "+5511987654321"})
    assert sent.json()["data"]["ok"] is True
    assert client.post(f"{URL}/test-message", headers=coord, json={"phoneE164": "123"}).status_code == 422

    state["response"] = httpx.Response(401, json={"error": {"code": 190}})
    assert client.post(f"{URL}/check", headers=coord).json()["data"]["lastCheck"]["ok"] is False

    changed = client.put(URL, headers=coord, json={**CLOUD, "provider": "fake", "phoneNumberId": "55555"})
    assert changed.json()["data"]["lastCheck"] is None
    assert len(calls) == 3


def test_test_calls_are_throttled(client: TestClient, coord, meta):
    client.put(URL, headers=coord, json=CLOUD)
    codes = [client.post(f"{URL}/check", headers=coord).status_code for _ in range(11)]
    assert codes[-1] == 429


def test_unreadable_token_holds_queue_and_removal_returns_to_simulation(
    client: TestClient, db: Session, coord, monkeypatch
):
    client.put(URL, headers=coord, json=CLOUD)
    monkeypatch.setattr(get_settings(), "settings_encryption_key", "chave-trocada")
    data = client.get(URL, headers=coord).json()["data"]
    assert data["tokenUnreadable"] and not data["hasAccessToken"]
    job = _job(db)
    assert run_worker_cycle(db) == 0
    assert job.attempts == 0

    removed = client.delete(f"{URL}/token", headers=coord).json()["data"]
    assert removed["provider"] == "fake" and not removed["tokenUnreadable"]
