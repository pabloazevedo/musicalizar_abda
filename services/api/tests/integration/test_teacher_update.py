"""Integração: edição de professores via PATCH /teachers/:id."""

from __future__ import annotations

from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import AuditLog, User
from tests.conftest import auth_header

pytestmark = pytest.mark.integration

API = "/api/v1"
ADDRESS = {
    "cep": "06093000",
    "addressStreet": "Rua A",
    "addressNumber": "100",
    "addressComplement": "Casa 2",
    "addressNeighborhood": "Centro",
    "addressCity": "Osasco",
    "addressUf": "SP",
}


@pytest.fixture()
def coord(client: TestClient, staff_coord: User) -> dict[str, str]:
    return auth_header(client, staff_coord.email, "CoordTest1!")


def _audits(db: Session, action: str, entity_id) -> list[AuditLog]:
    return list(db.scalars(select(AuditLog).where(AuditLog.action == action, AuditLog.entity_id == entity_id)))


def test_update_persists_and_audits_only_changed_fields(
    client: TestClient, db: Session, coord, teacher_user: User, cpf_pool: Callable[[], str]
):
    url = f"{API}/teachers/{teacher_user.id}"
    new_cpf = cpf_pool()
    res = client.patch(
        url,
        headers=coord,
        json={
            "displayName": "  Prof Editado ",
            "cpf": new_cpf,
            "phoneE164": "+5511997000002",
            "role": "TEACHER",
            "password": "NovaSenha1!",
            **ADDRESS,
        },
    )
    assert res.status_code == 200, res.text

    saved = client.get(url, headers=coord).json()["data"]
    assert saved["displayName"] == "Prof Editado"
    assert saved["cpf"] == new_cpf
    assert {k: saved[k] for k in ADDRESS} == ADDRESS
    auth_header(client, teacher_user.email, "NovaSenha1!")

    [audit] = _audits(db, "teacher.update", teacher_user.id)
    assert set(audit.meta["changedFields"]) == {"displayName", "cpf", "password", *ADDRESS}
    assert new_cpf not in str(audit.meta)
    assert "NovaSenha1!" not in str(audit.meta)


def test_update_audits_role_and_status_transitions(client: TestClient, db: Session, coord, teacher_user: User):
    res = client.patch(
        f"{API}/teachers/{teacher_user.id}", headers=coord, json={"role": "COORDINATOR", "isActive": False}
    )
    assert res.status_code == 200, res.text
    [audit] = _audits(db, "teacher.update", teacher_user.id)
    assert audit.meta["role"] == {"before": "TEACHER", "after": "COORDINATOR"}
    assert audit.meta["isActive"] == {"before": True, "after": False}


def test_update_without_changes_writes_no_audit(client: TestClient, db: Session, coord, teacher_user: User):
    res = client.patch(f"{API}/teachers/{teacher_user.id}", headers=coord, json={"displayName": "Prof Teste"})
    assert res.status_code == 200
    assert _audits(db, "teacher.update", teacher_user.id) == []


def test_create_audit_omits_cpf(client: TestClient, db: Session, coord, cpf_pool: Callable[[], str]):
    cpf = cpf_pool()
    res = client.post(
        f"{API}/teachers",
        headers=coord,
        json={
            "email": f"audit.{cpf}@abda.org",
            "displayName": "Prof Audit",
            "password": "SenhaForte1",
            "cpf": cpf,
            "phoneE164": "+5511987654321",
        },
    )
    assert res.status_code == 201, res.text
    [audit] = _audits(db, "teacher.create", res.json()["data"]["id"])
    assert "cpf" not in audit.meta


def test_list_omits_personal_data(client: TestClient, coord, teacher_user: User):
    rows = client.get(f"{API}/teachers", headers=coord).json()["data"]
    row = next(r for r in rows if r["id"] == str(teacher_user.id))
    assert row["isTeacher"] is True
    assert not {"cpf", "phoneE164", *ADDRESS} & row.keys()


def test_cannot_deactivate_own_account(client: TestClient, coord, staff_coord: User):
    res = client.patch(f"{API}/teachers/{staff_coord.id}", headers=coord, json={"isActive": False})
    assert res.status_code == 403
    assert client.get(f"{API}/teachers/{staff_coord.id}", headers=coord).json()["data"]["isActive"] is True


def test_duplicate_cpf_rejected_without_partial_update(
    client: TestClient, coord, staff_coord: User, teacher_user: User
):
    taken = client.get(f"{API}/teachers/{staff_coord.id}", headers=coord).json()["data"]["cpf"]
    url = f"{API}/teachers/{teacher_user.id}"
    res = client.patch(url, headers=coord, json={"displayName": "Outro Nome", "cpf": taken})
    assert res.status_code == 409
    assert client.get(url, headers=coord).json()["data"]["displayName"] == "Prof Teste"


def test_blank_name_rejected(client: TestClient, coord, teacher_user: User):
    res = client.patch(f"{API}/teachers/{teacher_user.id}", headers=coord, json={"displayName": "   "})
    assert res.status_code == 422


def test_address_kept_when_omitted_and_cleared_with_null_cep(client: TestClient, coord, teacher_user: User):
    url = f"{API}/teachers/{teacher_user.id}"
    assert client.patch(url, headers=coord, json=ADDRESS).status_code == 200
    kept = client.patch(url, headers=coord, json={"displayName": "Outro Nome"}).json()["data"]
    assert kept["cep"] == ADDRESS["cep"]
    assert client.patch(url, headers=coord, json={"addressStreet": "Rua B"}).status_code == 400
    cleared = client.patch(url, headers=coord, json={"cep": None}).json()["data"]
    assert all(cleared[k] is None for k in ADDRESS)


def test_deactivation_transfers_active_classes(
    client: TestClient, db: Session, coord, staff_coord: User, teacher_user: User
):
    def make(name: str) -> str:
        res = client.post(
            f"{API}/class-groups",
            headers=coord,
            json={"name": name, "instrumentOrSubject": "Violino", "teacherId": str(teacher_user.id)},
        )
        assert res.status_code == 201, res.text
        return res.json()["data"]["id"]

    active, archived = make("Ativa"), make("Arquivada")
    assert client.patch(f"{API}/class-groups/{archived}", headers=coord, json={"isActive": False}).status_code == 200

    url = f"{API}/teachers/{teacher_user.id}"
    target = str(staff_coord.id)
    assert client.patch(url, headers=coord, json={"transferClassesTo": target}).status_code == 400
    own = {"isActive": False, "transferClassesTo": str(teacher_user.id)}
    assert client.patch(url, headers=coord, json=own).status_code == 400

    res = client.patch(url, headers=coord, json={"isActive": False, "transferClassesTo": target})
    assert res.status_code == 200, res.text
    assert client.get(f"{API}/class-groups/{active}", headers=coord).json()["data"]["teacherId"] == target
    archived_owner = client.get(f"{API}/class-groups/{archived}", headers=coord).json()["data"]["teacherId"]
    assert archived_owner == str(teacher_user.id)
    [audit] = _audits(db, "teacher.update", teacher_user.id)
    assert audit.meta["classesTransferred"] == [active]
