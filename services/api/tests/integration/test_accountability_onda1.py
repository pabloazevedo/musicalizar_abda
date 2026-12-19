"""Onda 1 — elegibilidade, auditoria, exports de prestação de contas."""

from __future__ import annotations

import uuid
from datetime import date, timedelta
from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import AuditLog
from tests.conftest import auth_header

pytestmark = pytest.mark.integration


def _create_authorized_student(client: TestClient, headers: dict[str, str], cpf: str) -> str:
    res = client.post(
        "/api/v1/students",
        headers=headers,
        json={
            "fullName": f"Aluno Teste {cpf[-4:]}",
            "cpf": cpf,
            "birthDate": "2000-01-01",
            "phoneE164": "+5511976543210",
            "lgpdConsent": True,
            "enrollmentConsent": True,
            "consentSignerRole": "SELF",
            "consentSignedPlace": "São Paulo - SP",
            "signerFullName": f"Aluno Teste {cpf[-4:]}",
            "instituteRepresentativeName": "Coord Abda",
            "addressNeighborhood": "Centro",
            "addressCity": "São Paulo",
            "addressUf": "SP",
            "cep": "01001000",
            "addressStreet": "Rua A",
            "addressNumber": "100",
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["data"]["id"]


def test_onda1_attendance_eligibility_audit_and_exports(
    client: TestClient,
    db: Session,
    staff_coord,
    cpf_pool: Callable[[], str],
):
    headers = auth_header(client, staff_coord.email, "CoordTest1!")

    cg_res = client.post(
        "/api/v1/class-groups",
        headers=headers,
        json={
            "name": f"Turma PC {uuid.uuid4().hex[:6]}",
            "instrumentOrSubject": "Violão",
            "durationMinutes": 90,
            "startsAtLocal": "14:00",
            "teacherId": str(staff_coord.id),
        },
    )
    assert cg_res.status_code == 201, cg_res.text
    class_id = cg_res.json()["data"]["id"]
    assert cg_res.json()["data"]["durationMinutes"] == 90

    student_id = _create_authorized_student(client, headers, cpf_pool())
    enrolled_at = (date.today() - timedelta(days=14)).isoformat()
    en_res = client.post(
        f"/api/v1/class-groups/{class_id}/enrollments",
        headers=headers,
        json={"studentId": student_id, "enrolledAt": enrolled_at},
    )
    assert en_res.status_code == 201, en_res.text
    enrollment_id = en_res.json()["data"]["id"]

    session_date = date.today().isoformat()
    att = client.post(
        f"/api/v1/class-groups/{class_id}/attendance-sessions",
        headers=headers,
        json={
            "sessionDate": session_date,
            "status": "HELD",
            "content": "Afinação e arpejos",
            "durationMinutes": 90,
            "records": [{"studentId": student_id, "status": "PRESENT"}],
        },
    )
    assert att.status_code == 201, att.text
    body = att.json()["data"]
    assert body["status"] == "HELD"
    assert body["content"] == "Afinação e arpejos"
    assert body["durationMinutes"] == 90

    # correção com before/after auditável
    att2 = client.post(
        f"/api/v1/class-groups/{class_id}/attendance-sessions",
        headers=headers,
        json={
            "sessionDate": session_date,
            "status": "HELD",
            "content": "Afinação e arpejos (revisão)",
            "records": [{"studentId": student_id, "status": "LATE", "notes": "chegou 10min atrasado"}],
        },
    )
    assert att2.status_code == 201, att2.text

    audits = db.scalars(
        select(AuditLog).where(AuditLog.action.in_(["attendance.create", "attendance.update"]))
    ).all()
    assert any(a.action == "attendance.create" for a in audits)
    assert any(a.action == "attendance.update" and a.meta and "before" in a.meta for a in audits)

    # encerrar matrícula exige motivo
    bad_end = client.patch(
        f"/api/v1/enrollments/{enrollment_id}",
        headers=headers,
        json={"status": "ENDED", "endedAt": date.today().isoformat()},
    )
    assert bad_end.status_code == 400

    end = client.patch(
        f"/api/v1/enrollments/{enrollment_id}",
        headers=headers,
        json={
            "status": "ENDED",
            "endedAt": date.today().isoformat(),
            "endReason": "DROPPED",
            "endReasonNotes": "Mudança de cidade",
        },
    )
    assert end.status_code == 200, end.text
    assert end.json()["data"]["endReason"] == "DROPPED"

    # ainda pode lançar presença retroativa se estava matriculado na data
    past = (date.today() - timedelta(days=7)).isoformat()
    retro = client.post(
        f"/api/v1/class-groups/{class_id}/attendance-sessions",
        headers=headers,
        json={
            "sessionDate": past,
            "status": "HELD",
            "content": "Aula retroativa",
            "records": [{"studentId": student_id, "status": "PRESENT"}],
        },
    )
    assert retro.status_code == 201, retro.text

    # aluno nunca matriculado → rejeita
    other = _create_authorized_student(client, headers, cpf_pool())
    reject = client.post(
        f"/api/v1/class-groups/{class_id}/attendance-sessions",
        headers=headers,
        json={
            "sessionDate": session_date,
            "status": "HELD",
            "records": [{"studentId": other, "status": "PRESENT"}],
        },
    )
    assert reject.status_code == 400

    year = date.today().year
    month = date.today().month
    pdf = client.get(
        f"/api/v1/accountability/attendance-sheet.pdf?classGroupId={class_id}&year={year}&month={month}",
        headers=headers,
    )
    assert pdf.status_code == 200, pdf.text
    assert pdf.headers["content-type"].startswith("application/pdf")
    assert pdf.content[:4] == b"%PDF"
    assert "X-Document-SHA256" in pdf.headers

    diary = client.get(
        f"/api/v1/accountability/class-diary.pdf?classGroupId={class_id}&year={year}&month={month}",
        headers=headers,
    )
    assert diary.status_code == 200
    assert diary.content[:4] == b"%PDF"

    csv_res = client.get(
        f"/api/v1/accountability/attendance.csv?from={past}&to={session_date}&classGroupId={class_id}",
        headers=headers,
    )
    assert csv_res.status_code == 200
    assert "studentName" in csv_res.text
    assert "Afinação" in csv_res.text or "Aula retroativa" in csv_res.text

    served = client.get(
        f"/api/v1/accountability/served-public?from={past}&to={session_date}&format=json",
        headers=headers,
    )
    assert served.status_code == 200, served.text
    data = served.json()["data"]
    assert data["uniqueBeneficiaries"] >= 1

    served_pdf = client.get(
        f"/api/v1/accountability/served-public?from={past}&to={session_date}&format=pdf",
        headers=headers,
    )
    assert served_pdf.status_code == 200
    assert served_pdf.content[:4] == b"%PDF"


def test_cancelled_session_without_records(
    client: TestClient,
    staff_coord,
):
    headers = auth_header(client, staff_coord.email, "CoordTest1!")
    cg_res = client.post(
        "/api/v1/class-groups",
        headers=headers,
        json={
            "name": f"Turma Cancel {uuid.uuid4().hex[:6]}",
            "durationMinutes": 60,
            "teacherId": str(staff_coord.id),
        },
    )
    class_id = cg_res.json()["data"]["id"]
    res = client.post(
        f"/api/v1/class-groups/{class_id}/attendance-sessions",
        headers=headers,
        json={
            "sessionDate": date.today().isoformat(),
            "status": "CANCELLED",
            "statusReason": "Chuva forte",
            "content": "Aula não realizada",
            "records": [],
        },
    )
    assert res.status_code == 201, res.text
    assert res.json()["data"]["status"] == "CANCELLED"
