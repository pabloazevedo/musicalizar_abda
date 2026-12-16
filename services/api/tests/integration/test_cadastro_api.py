"""Integração: cadastro de professores, alunos e turmas via API HTTP."""

from __future__ import annotations

from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

from app.models import User
from tests.conftest import auth_header

pytestmark = pytest.mark.integration

VALID_GUARDIAN_CPF = "45317828791"


def _adult_student_payload(cpf: str, **extra) -> dict:
    payload = {
        "fullName": "Aluno Adulto",
        "cpf": cpf,
        "rg": "11.111.111-1",
        "phoneE164": "+5511976543210",
        "birthDate": "2000-01-01",
        "courseOrWorkshop": "Teclado",
        "schoolShift": "EVENING",
        "schedulePreference": "Segunda 19h",
        "classLocation": "Sede Instituto Abda",
        "lgpdConsent": True,
        "enrollmentConsent": True,
        "consentSignerRole": "SELF",
        "consentSignedPlace": "Rio de Janeiro - RJ",
        "signerFullName": "Aluno Adulto",
        "instituteRepresentativeName": "Coord Abda",
        "whatsappOptIn": True,
    }
    payload.update(extra)
    return payload


def _minor_student_payload(cpf: str, **extra) -> dict:
    payload = {
        "fullName": "Aluno Novo",
        "cpf": cpf,
        "rg": "22.222.222-2",
        "phoneE164": "+5511976543210",
        "birthDate": "2012-05-10",
        "guardianName": "Responsável",
        "guardianRelationship": "Mãe",
        "guardianRg": "33.333.333-3",
        "guardianCpf": VALID_GUARDIAN_CPF,
        "guardianPhoneE164": "+5511965432109",
        "courseOrWorkshop": "Violão",
        "schoolShift": "AFTERNOON",
        "lgpdConsent": True,
        "enrollmentConsent": True,
        "consentSignerRole": "LEGAL_GUARDIAN",
        "consentSignedPlace": "São Paulo - SP",
        "signerFullName": "Responsável",
        "instituteRepresentativeName": "Coord Abda",
        "whatsappOptIn": True,
    }
    payload.update(extra)
    return payload


def test_create_teacher_as_coordinator(
    client: TestClient,
    staff_coord: User,
    cpf_pool: Callable[[], str],
):
    headers = auth_header(client, staff_coord.email, "CoordTest1!")
    cpf = cpf_pool()
    res = client.post(
        "/api/v1/teachers",
        headers=headers,
        json={
            "email": f"prof.{cpf}@abda.org",
            "displayName": "Professora Nova",
            "password": "SenhaForte1",
            "cpf": cpf,
            "phoneE164": "+5511987654321",
            "role": "TEACHER",
        },
    )
    assert res.status_code == 201, res.text
    body = res.json()["data"]
    assert body["displayName"] == "Professora Nova"
    assert body["role"] == "TEACHER"
    assert body["isTeacher"] is True
    assert body["cpf"] == cpf


def test_create_teacher_forbidden_for_plain_teacher(
    client: TestClient,
    teacher_user: User,
    cpf_pool: Callable[[], str],
):
    headers = auth_header(client, teacher_user.email, "TeacherT1!")
    res = client.post(
        "/api/v1/teachers",
        headers=headers,
        json={
            "email": "outro@abda.org",
            "displayName": "Outro",
            "password": "SenhaForte1",
            "cpf": cpf_pool(),
            "phoneE164": "+5511987654321",
        },
    )
    assert res.status_code == 403


def test_create_teacher_duplicate_email(
    client: TestClient,
    staff_coord: User,
    cpf_pool: Callable[[], str],
):
    headers = auth_header(client, staff_coord.email, "CoordTest1!")
    payload = {
        "email": "dup.prof@abda.org",
        "displayName": "Dup",
        "password": "SenhaForte1",
        "cpf": cpf_pool(),
        "phoneE164": "+5511987654321",
    }
    assert client.post("/api/v1/teachers", headers=headers, json=payload).status_code == 201
    payload["cpf"] = cpf_pool()
    res = client.post("/api/v1/teachers", headers=headers, json=payload)
    assert res.status_code == 409


def test_create_student_as_teacher(
    client: TestClient,
    teacher_user: User,
    cpf_pool: Callable[[], str],
):
    headers = auth_header(client, teacher_user.email, "TeacherT1!")
    cpf = cpf_pool()
    res = client.post(
        "/api/v1/students",
        headers=headers,
        json=_minor_student_payload(cpf),
    )
    assert res.status_code == 201, res.text
    data = res.json()["data"]
    assert data["fullName"] == "Aluno Novo"
    assert data["cpf"] == cpf
    assert data["age"] is not None and data["age"] < 18
    assert data["consentSignerRole"] == "LEGAL_GUARDIAN"
    assert data["studyAuthorized"] is True
    assert data["createdByUserId"] == str(teacher_user.id)


def test_create_student_minor_requires_guardian(
    client: TestClient,
    teacher_user: User,
    cpf_pool: Callable[[], str],
):
    headers = auth_header(client, teacher_user.email, "TeacherT1!")
    res = client.post(
        "/api/v1/students",
        headers=headers,
        json=_minor_student_payload(
            cpf_pool(),
            guardianName=None,
            guardianRelationship=None,
            guardianCpf=None,
            guardianPhoneE164=None,
            fullName="Menor Sem Resp",
        ),
    )
    assert res.status_code == 400
    assert "responsável" in res.json()["error"]["message"].lower() or "Responsável" in res.json()[
        "error"
    ]["message"] or "menor" in res.json()["error"]["message"].lower()


def test_create_student_minor_rejects_self_signature(
    client: TestClient,
    teacher_user: User,
    cpf_pool: Callable[[], str],
):
    headers = auth_header(client, teacher_user.email, "TeacherT1!")
    res = client.post(
        "/api/v1/students",
        headers=headers,
        json=_minor_student_payload(
            cpf_pool(),
            consentSignerRole="SELF",
            signerFullName="Aluno Novo",
        ),
    )
    assert res.status_code == 400
    assert "18" in res.json()["error"]["message"]


def test_create_student_duplicate_cpf(
    client: TestClient,
    teacher_user: User,
    cpf_pool: Callable[[], str],
):
    headers = auth_header(client, teacher_user.email, "TeacherT1!")
    cpf = cpf_pool()
    payload = _adult_student_payload(cpf, fullName="Aluno A", signerFullName="Aluno A")
    assert client.post("/api/v1/students", headers=headers, json=payload).status_code == 201
    payload["fullName"] = "Aluno B"
    payload["signerFullName"] = "Aluno B"
    res = client.post("/api/v1/students", headers=headers, json=payload)
    assert res.status_code == 409


def test_create_class_group_as_teacher_with_profile(
    client: TestClient,
    teacher_user: User,
):
    headers = auth_header(client, teacher_user.email, "TeacherT1!")
    res = client.post(
        "/api/v1/class-groups",
        headers=headers,
        json={"name": "Turma Violão", "instrumentOrSubject": "Violão"},
    )
    assert res.status_code == 201, res.text
    data = res.json()["data"]
    assert data["name"] == "Turma Violão"
    assert data["teacherId"] == str(teacher_user.id)


def test_create_class_group_staff_assigns_teacher(
    client: TestClient,
    staff_coord: User,
    teacher_user: User,
):
    headers = auth_header(client, staff_coord.email, "CoordTest1!")
    res = client.post(
        "/api/v1/class-groups",
        headers=headers,
        json={
            "name": "Turma Staff",
            "instrumentOrSubject": "Teclado",
            "teacherId": str(teacher_user.id),
        },
    )
    assert res.status_code == 201, res.text
    data = res.json()["data"]
    assert data["teacherId"] == str(teacher_user.id)
    assert data["name"] == "Turma Staff"


def test_create_class_group_staff_self_when_has_profile(
    client: TestClient,
    staff_coord: User,
):
    headers = auth_header(client, staff_coord.email, "CoordTest1!")
    res = client.post(
        "/api/v1/class-groups",
        headers=headers,
        json={"name": "Turma Coord", "instrumentOrSubject": "Canto"},
    )
    assert res.status_code == 201, res.text
    assert res.json()["data"]["teacherId"] == str(staff_coord.id)


def test_list_after_create(
    client: TestClient,
    staff_coord: User,
    teacher_user: User,
    cpf_pool: Callable[[], str],
):
    """Fluxo: coord cria professor; professor cria aluno e turma; listagens refletem."""
    coord_h = auth_header(client, staff_coord.email, "CoordTest1!")
    cpf = cpf_pool()
    email = f"flow.{cpf}@abda.org"
    created = client.post(
        "/api/v1/teachers",
        headers=coord_h,
        json={
            "email": email,
            "displayName": "Flow Prof",
            "password": "SenhaForte1",
            "cpf": cpf,
            "phoneE164": "+5511911223344",
        },
    )
    assert created.status_code == 201, created.text

    prof_h = auth_header(client, email, "SenhaForte1")
    student_cpf = cpf_pool()
    st = client.post(
        "/api/v1/students",
        headers=prof_h,
        json=_adult_student_payload(
            student_cpf,
            fullName="Flow Aluno",
            signerFullName="Flow Aluno",
            birthDate="2001-02-02",
        ),
    )
    assert st.status_code == 201, st.text
    student_body = st.json()["data"]
    assert student_body["studyAuthorized"] is True
    assert student_body["cpf"] == student_cpf
    student_id = student_body["id"]

    cg = client.post(
        "/api/v1/class-groups",
        headers=prof_h,
        json={"name": "Flow Turma", "instrumentOrSubject": "Flauta"},
    )
    assert cg.status_code == 201, cg.text

    teachers = client.get("/api/v1/teachers", headers=coord_h)
    assert teachers.status_code == 200
    assert any(t["email"] == email for t in teachers.json()["data"])

    students = client.get("/api/v1/students", headers=prof_h)
    assert students.status_code == 200
    listed = students.json()["data"]
    match = next((s for s in listed if s["id"] == student_id), None)
    assert match is not None
    assert match["fullName"] == "Flow Aluno"
    # List payload omits PII (for_list=True); detail/create still returns cpf.
    assert "cpf" not in match

    groups = client.get("/api/v1/class-groups", headers=prof_h)
    assert groups.status_code == 200
    assert any(g["name"] == "Flow Turma" for g in groups.json()["data"])


def test_upload_signed_documents(
    client: TestClient,
    teacher_user: User,
    cpf_pool: Callable[[], str],
):
    headers = auth_header(client, teacher_user.email, "TeacherT1!")
    created = client.post(
        "/api/v1/students",
        headers=headers,
        json=_minor_student_payload(cpf_pool()),
    )
    assert created.status_code == 201, created.text
    student_id = created.json()["data"]["id"]

    pdf_bytes = b"%PDF-1.4 signed ficha test"
    res = client.post(
        f"/api/v1/students/{student_id}/documents",
        headers=headers,
        data={"kind": "REGISTRATION_FORM"},
        files={"file": ("ficha-assinada.pdf", pdf_bytes, "application/pdf")},
    )
    assert res.status_code == 201, res.text
    doc = res.json()["data"]
    assert doc["kind"] == "REGISTRATION_FORM"
    assert "Ficha" in doc["kindLabel"]

    listed = client.get(f"/api/v1/students/{student_id}/documents", headers=headers)
    assert listed.status_code == 200
    assert len(listed.json()["data"]) == 1

    dl = client.get(
        f"/api/v1/students/{student_id}/documents/{doc['id']}/download",
        headers=headers,
    )
    assert dl.status_code == 200
    assert dl.content == pdf_bytes
