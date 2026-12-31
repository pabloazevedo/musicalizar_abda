"""Retenção (guarda ~10 anos MROSC) e anonimização LGPD de ex-alunos (Onda 3.4).

Anonimizar remove dados pessoais, mas mantém o aluno como registro para que listas
de presença, frequência e agregados (idade por ano, bairro) continuem reproduzíveis.
"""

from __future__ import annotations

import csv
import io
from collections import defaultdict
from datetime import date, datetime, timezone
from typing import Any
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models import AttendanceRecord, AttendanceSession, Student, StudentDocument
from app.models.enums import EnrollmentStatus
from app.services.student_documents import delete_if_exists

ANONYMIZED_NAME = "Beneficiário anonimizado"


def _add_years(d: date, years: int) -> date:
    try:
        return d.replace(year=d.year + years)
    except ValueError:
        return d.replace(year=d.year + years, day=28)


def _last_attendance_by_student(db: Session) -> dict[UUID, date]:
    rows = db.execute(
        select(AttendanceRecord.student_id, func.max(AttendanceSession.session_date))
        .join(AttendanceSession, AttendanceSession.id == AttendanceRecord.session_id)
        .group_by(AttendanceRecord.student_id)
    ).all()
    return {sid: d for sid, d in rows}


def _student_status(s: Student, last_attendance: date | None, years: int, today: date) -> dict[str, Any]:
    open_enrollment = any(e.status != EnrollmentStatus.ENDED for e in s.enrollments)
    candidates = [s.created_at.date()]
    if last_attendance:
        candidates.append(last_attendance)
    if s.consent_signed_at:
        candidates.append(s.consent_signed_at.date())
    for e in s.enrollments:
        candidates.append(e.ended_at or e.enrolled_at)
    last_activity = max(candidates)
    retain_until = _add_years(last_activity, years)
    if s.anonymized_at:
        state = "ANONYMIZED"
    elif open_enrollment:
        state = "ACTIVE"
    elif retain_until <= today:
        state = "ELIGIBLE"
    else:
        state = "RETAINED"
    return {
        "studentId": str(s.id),
        "fullName": s.full_name,
        "state": state,
        "lastActivity": last_activity.isoformat(),
        "retainUntil": retain_until.isoformat(),
        "anonymizedAt": s.anonymized_at.isoformat() if s.anonymized_at else None,
    }


def build_retention_report(db: Session, *, years: int, today: date | None = None) -> dict[str, Any]:
    today = today or date.today()
    last_att = _last_attendance_by_student(db)
    students = db.scalars(select(Student).options(selectinload(Student.enrollments))).all()
    rows = [_student_status(s, last_att.get(s.id), years, today) for s in students]

    totals: dict[str, int] = defaultdict(int)
    by_year: dict[int, int] = defaultdict(int)
    for r in rows:
        totals[r["state"]] += 1
        if r["state"] == "RETAINED":
            by_year[int(r["retainUntil"][:4])] += 1

    eligible = sorted((r for r in rows if r["state"] == "ELIGIBLE"), key=lambda r: r["retainUntil"])
    retained = sorted((r for r in rows if r["state"] == "RETAINED"), key=lambda r: r["retainUntil"])
    return {
        "today": today.isoformat(),
        "retentionYears": years,
        "totals": {k: totals.get(k, 0) for k in ("ACTIVE", "RETAINED", "ELIGIBLE", "ANONYMIZED")},
        "retainedUntilByYear": dict(sorted(by_year.items())),
        "eligible": eligible,
        "retained": retained,
        "rule": (
            f"Guarda: {years} anos após a última atividade (presença, matrícula, encerramento ou consentimento). "
            "Alunos com matrícula ativa ou pausada não entram em contagem de prazo."
        ),
    }


def retention_csv(payload: dict[str, Any]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["studentId", "estado", "ultimaAtividade", "guardarAte"])
    for r in payload["eligible"] + payload["retained"]:
        writer.writerow([r["studentId"], r["state"], r["lastActivity"], r["retainUntil"]])
    return buf.getvalue()


def eligible_student_ids(db: Session, *, years: int, today: date | None = None) -> set[UUID]:
    report = build_retention_report(db, years=years, today=today)
    return {UUID(r["studentId"]) for r in report["eligible"]}


def anonymize_student(db: Session, student: Student) -> int:
    """Remove PII do aluno e apaga documentos anexos. Retorna quantos documentos foram removidos."""
    docs = db.scalars(select(StudentDocument).where(StudentDocument.student_id == student.id)).all()
    for doc in docs:
        delete_if_exists(doc.storage_path)
        db.delete(doc)

    now = datetime.now(timezone.utc)
    tag = student.id.hex[:8]
    student.full_name = f"{ANONYMIZED_NAME} {tag}"
    student.cpf = f"ANON-{student.id.hex}"
    student.rg = None
    student.email = None
    if student.birth_date:
        student.birth_date = date(student.birth_date.year, 1, 1)
    student.phone_e164 = ""
    student.alt_phone_e164 = None
    student.cep = None
    student.address_street = None
    student.address_number = None
    student.address_complement = None
    student.guardian_name = None
    student.guardian_relationship = None
    student.guardian_rg = None
    student.guardian_cpf = None
    student.guardian_phone_e164 = None
    student.schedule_preference = None
    student.consent_signed_place = None
    student.signer_full_name = f"{ANONYMIZED_NAME} {tag}"
    student.notes = None
    student.whatsapp_opt_in = False
    student.archived_at = student.archived_at or now
    student.anonymized_at = now
    return len(docs)
