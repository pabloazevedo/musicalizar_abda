"""Integração: cadastro de professores, alunos e turmas via API HTTP."""

from __future__ import annotations

from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

from app.models import User
from tests.conftest import auth_header

pytestmark = pytest.mark.integration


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
        json={
            "fullName": "Aluno Novo",
            "cpf": cpf,
            "phoneE164": "+5511976543210",
            "birthDate": "2012-05-10",
            "guardianName": "Responsável",
            "guardianPhoneE164": "+5511965432109",
            "whatsappOptIn": True,
        },
    )
    assert res.status_code == 201, res.text
    data = res.json()["data"]
    assert data["fullName"] == "Aluno Novo"
    assert data["cpf"] == cpf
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
        json={
            "fullName": "Menor Sem Resp",
            "cpf": cpf_pool(),
            "phoneE164": "+5511976543210",
            "birthDate": "2015-01-01",
        },
    )
    assert res.status_code == 400
    assert "Responsável" in res.json()["error"]["message"]


def test_create_student_duplicate_cpf(
    client: TestClient,
    teacher_user: User,
    cpf_pool: Callable[[], str],
):
    headers = auth_header(client, teacher_user.email, "TeacherT1!")
    cpf = cpf_pool()
    payload = {
        "fullName": "Aluno A",
        "cpf": cpf,
        "phoneE164": "+5511976543210",
        "birthDate": "2000-01-01",
    }
    assert client.post("/api/v1/students", headers=headers, json=payload).status_code == 201
    payload["fullName"] = "Aluno B"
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
        json={
            "fullName": "Flow Aluno",
            "cpf": student_cpf,
            "phoneE164": "+5511911223355",
            "birthDate": "2001-02-02",
        },
    )
    assert st.status_code == 201, st.text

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
    assert any(s["cpf"] == student_cpf for s in students.json()["data"])

    groups = client.get("/api/v1/class-groups", headers=prof_h)
    assert groups.status_code == 200
    assert any(g["name"] == "Flow Turma" for g in groups.json()["data"])
