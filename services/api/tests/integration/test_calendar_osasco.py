"""Calendário Osasco + pausas por serviço nas listas de presença."""

from __future__ import annotations

import uuid
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.conftest import auth_header

pytestmark = pytest.mark.integration


def test_calendar_day_and_service_pause_on_sheet(
    client: TestClient,
    db: Session,
    staff_coord,
):
    headers = auth_header(client, staff_coord.email, "CoordTest1!")

    # feriado municipal Osasco
    emancip = client.get("/api/v1/calendar/day", headers=headers, params={"date": "2026-02-19"})
    assert emancip.status_code == 200, emancip.text
    body = emancip.json()["data"]
    assert body["isHoliday"] is True
    assert body["isSchoolDay"] is False

    # dia útil comum
    weekday = client.get("/api/v1/calendar/day", headers=headers, params={"date": "2026-03-16"})
    assert weekday.status_code == 200
    assert weekday.json()["data"]["isBusinessDay"] is True
    assert weekday.json()["data"]["isSchoolDay"] is True

    cg = client.post(
        "/api/v1/class-groups",
        headers=headers,
        json={
            "name": f"Turma Cal {uuid.uuid4().hex[:6]}",
            "instrumentOrSubject": "Violino",
            "durationMinutes": 60,
            "startsAtLocal": "10:00",
            "teacherId": str(staff_coord.id),
        },
    )
    assert cg.status_code == 201, cg.text
    class_id = cg.json()["data"]["id"]

    start = date.today()
    # alinhar a uma segunda-feira futura próxima
    start = start + timedelta(days=(7 - start.weekday()) % 7 or 7)
    end = start + timedelta(days=14)

    pause = client.post(
        "/api/v1/calendar/breaks",
        headers=headers,
        json={
            "kind": "SERVICE_PAUSE",
            "name": "Pausa 15 dias — Violino",
            "classGroupId": class_id,
            "startDate": start.isoformat(),
            "endDate": end.isoformat(),
        },
    )
    assert pause.status_code == 201, pause.text
    assert pause.json()["data"]["classGroupId"] == class_id
    pause_id = pause.json()["data"]["id"]

    mid = start + timedelta(days=3)
    if mid.weekday() >= 5:
        mid = start + timedelta(days=1)
    day = client.get(
        "/api/v1/calendar/day",
        headers=headers,
        params={"date": mid.isoformat(), "classGroupId": class_id},
    )
    assert day.status_code == 200, day.text
    info = day.json()["data"]
    assert info["isRecess"] is True
    assert info["isSchoolDay"] is False

    # range da turma marca dias da pausa como não letivos
    rng = client.get(
        "/api/v1/calendar/range",
        headers=headers,
        params={
            "from": start.isoformat(),
            "to": end.isoformat(),
            "classGroupId": class_id,
            "onlyNonSchool": "true",
        },
    )
    assert rng.status_code == 200, rng.text
    assert rng.json()["data"]["totals"]["servicePauseDays"] >= 1
    assert any(d.get("isRecess") for d in rng.json()["data"]["days"])

    # PDF da lista do mês da pausa
    pdf = client.get(
        "/api/v1/accountability/attendance-sheet.pdf",
        headers=headers,
        params={"classGroupId": class_id, "year": start.year, "month": start.month},
    )
    assert pdf.status_code == 200, pdf.text
    assert pdf.headers.get("content-type", "").startswith("application/pdf")
    assert pdf.headers.get("X-Document-SHA256")
    assert pdf.content.startswith(b"%PDF")

    deleted = client.delete(f"/api/v1/calendar/breaks/{pause_id}", headers=headers)
    assert deleted.status_code == 204


def test_teacher_cannot_create_service_pause(client: TestClient, teacher_user):
    headers = auth_header(client, teacher_user.email, "TeacherT1!")
    res = client.post(
        "/api/v1/calendar/breaks",
        headers=headers,
        json={
            "kind": "SERVICE_PAUSE",
            "name": "Tentativa",
            "startDate": "2026-03-01",
            "endDate": "2026-03-15",
        },
    )
    assert res.status_code == 403
