"""Geração de artefatos de prestação de contas (Onda 1)."""

from __future__ import annotations

import csv
import hashlib
import io
from calendar import monthrange
from collections import defaultdict
from datetime import date, datetime, timezone
from typing import Any
from uuid import UUID

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.br_validators import age_from_birth_date
from app.models import (
    AttendanceSession,
    ClassGroup,
    Enrollment,
    Student,
    User,
)
from app.models.enums import AttendanceStatus, SessionStatus

STATUS_LETTER = {
    AttendanceStatus.PRESENT: "P",
    AttendanceStatus.ABSENT: "F",
    AttendanceStatus.LATE: "A",
    AttendanceStatus.EXCUSED: "J",
}

SESSION_STATUS_PT = {
    SessionStatus.HELD: "Realizada",
    SessionStatus.CANCELLED: "Cancelada",
    SessionStatus.HOLIDAY: "Feriado/pausa",
    SessionStatus.MAKEUP: "Reposição",
}


def _month_bounds(year: int, month: int) -> tuple[date, date]:
    last = monthrange(year, month)[1]
    return date(year, month, 1), date(year, month, last)


def effective_duration(session: AttendanceSession, class_group: ClassGroup) -> int:
    if session.duration_minutes:
        return session.duration_minutes
    if class_group.duration_minutes:
        return class_group.duration_minutes
    return 60


def load_sessions(
    db: Session,
    class_group_id: UUID,
    from_date: date,
    to_date: date,
) -> list[AttendanceSession]:
    return list(
        db.scalars(
            select(AttendanceSession)
            .where(
                AttendanceSession.class_group_id == class_group_id,
                AttendanceSession.session_date >= from_date,
                AttendanceSession.session_date <= to_date,
            )
            .options(joinedload(AttendanceSession.records))
            .order_by(AttendanceSession.session_date.asc())
        )
        .unique()
        .all()
    )


def load_students_map(db: Session, student_ids: set[UUID]) -> dict[UUID, Student]:
    if not student_ids:
        return {}
    rows = db.scalars(select(Student).where(Student.id.in_(student_ids))).all()
    return {s.id: s for s in rows}


def teacher_display_name(db: Session, teacher_id: UUID) -> str:
    user = db.get(User, teacher_id)
    return user.display_name if user else str(teacher_id)


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def build_attendance_csv(
    db: Session,
    *,
    class_group_id: UUID | None,
    from_date: date,
    to_date: date,
    accessible_class_ids: set[UUID] | None,
) -> tuple[str, str]:
    q = (
        select(AttendanceSession)
        .where(
            AttendanceSession.session_date >= from_date,
            AttendanceSession.session_date <= to_date,
        )
        .options(
            joinedload(AttendanceSession.records),
            joinedload(AttendanceSession.class_group),
        )
        .order_by(AttendanceSession.session_date.asc())
    )
    if class_group_id:
        q = q.where(AttendanceSession.class_group_id == class_group_id)
    sessions = list(db.scalars(q).unique().all())
    if accessible_class_ids is not None:
        sessions = [s for s in sessions if s.class_group_id in accessible_class_ids]

    student_ids = {r.student_id for s in sessions for r in (s.records or [])}
    students = load_students_map(db, student_ids)

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "classGroupId",
            "classGroupName",
            "sessionDate",
            "sessionStatus",
            "durationMinutes",
            "content",
            "studentId",
            "studentName",
            "attendanceStatus",
            "recordNotes",
        ]
    )
    for s in sessions:
        cg = s.class_group
        duration = effective_duration(s, cg) if cg else (s.duration_minutes or 60)
        if not s.records:
            writer.writerow(
                [
                    str(s.class_group_id),
                    cg.name if cg else "",
                    s.session_date.isoformat(),
                    s.status.value if s.status else SessionStatus.HELD.value,
                    duration,
                    s.content or "",
                    "",
                    "",
                    "",
                    "",
                ]
            )
            continue
        for r in s.records:
            st = students.get(r.student_id)
            writer.writerow(
                [
                    str(s.class_group_id),
                    cg.name if cg else "",
                    s.session_date.isoformat(),
                    s.status.value if s.status else SessionStatus.HELD.value,
                    duration,
                    s.content or "",
                    str(r.student_id),
                    st.full_name if st else "",
                    r.status.value,
                    r.notes or "",
                ]
            )
    filename = f"frequencia_{from_date.isoformat()}_{to_date.isoformat()}.csv"
    return buf.getvalue(), filename


def build_served_public(
    db: Session,
    *,
    from_date: date,
    to_date: date,
    accessible_class_ids: set[UUID] | None,
) -> dict[str, Any]:
    q = (
        select(AttendanceSession)
        .where(
            AttendanceSession.session_date >= from_date,
            AttendanceSession.session_date <= to_date,
            AttendanceSession.status == SessionStatus.HELD,
        )
        .options(
            joinedload(AttendanceSession.records),
            joinedload(AttendanceSession.class_group),
        )
    )
    sessions = list(db.scalars(q).unique().all())
    if accessible_class_ids is not None:
        sessions = [s for s in sessions if s.class_group_id in accessible_class_ids]

    present_like = {AttendanceStatus.PRESENT, AttendanceStatus.LATE}
    by_student: dict[UUID, dict[str, Any]] = {}
    for s in sessions:
        for r in s.records or []:
            if r.status not in present_like:
                continue
            entry = by_student.setdefault(
                r.student_id,
                {
                    "studentId": str(r.student_id),
                    "presences": 0,
                    "classGroupIds": set(),
                    "classGroupNames": set(),
                },
            )
            entry["presences"] += 1
            entry["classGroupIds"].add(str(s.class_group_id))
            if s.class_group:
                entry["classGroupNames"].add(s.class_group.name)

    students = load_students_map(db, set(by_student.keys()))
    beneficiaries: list[dict[str, Any]] = []
    age_buckets: dict[str, int] = defaultdict(int)
    neighborhood_buckets: dict[str, int] = defaultdict(int)

    for sid, entry in by_student.items():
        st = students.get(sid)
        age = age_from_birth_date(st.birth_date) if st and st.birth_date else None
        bucket = _age_bucket(age)
        age_buckets[bucket] += 1
        neighborhood = (st.address_neighborhood or "Não informado") if st else "Não informado"
        city = (st.address_city or "") if st else ""
        territory = f"{neighborhood}" + (f" / {city}" if city else "")
        neighborhood_buckets[territory] += 1
        beneficiaries.append(
            {
                "studentId": str(sid),
                "fullName": st.full_name if st else str(sid),
                "birthDate": st.birth_date.isoformat() if st and st.birth_date else None,
                "age": age,
                "ageBucket": bucket,
                "neighborhood": neighborhood,
                "city": city or None,
                "presences": entry["presences"],
                "classGroups": sorted(entry["classGroupNames"]),
            }
        )

    beneficiaries.sort(key=lambda x: x["fullName"].lower())
    return {
        "from": from_date.isoformat(),
        "to": to_date.isoformat(),
        "uniqueBeneficiaries": len(beneficiaries),
        "ageBuckets": dict(sorted(age_buckets.items())),
        "territoryBuckets": dict(sorted(neighborhood_buckets.items(), key=lambda x: (-x[1], x[0]))),
        "beneficiaries": beneficiaries,
    }


def _age_bucket(age: int | None) -> str:
    if age is None:
        return "Não informado"
    if age <= 5:
        return "0-5"
    if age <= 11:
        return "6-11"
    if age <= 14:
        return "12-14"
    if age <= 17:
        return "15-17"
    if age <= 29:
        return "18-29"
    if age <= 59:
        return "30-59"
    return "60+"


def served_public_csv(payload: dict[str, Any]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "studentId",
            "fullName",
            "birthDate",
            "age",
            "ageBucket",
            "neighborhood",
            "city",
            "presences",
            "classGroups",
        ]
    )
    for b in payload["beneficiaries"]:
        writer.writerow(
            [
                b["studentId"],
                b["fullName"],
                b["birthDate"] or "",
                b["age"] if b["age"] is not None else "",
                b["ageBucket"],
                b["neighborhood"],
                b["city"] or "",
                b["presences"],
                "; ".join(b["classGroups"]),
            ]
        )
    return buf.getvalue()


def build_attendance_sheet_pdf(
    db: Session,
    *,
    class_group: ClassGroup,
    year: int,
    month: int,
    issuer_name: str,
) -> tuple[bytes, str, str]:
    from app.services.academic_calendar import classify_range
    from app.services.calendar_breaks import load_recess_intervals

    from_date, to_date = _month_bounds(year, month)
    recesses = load_recess_intervals(
        db, from_date, to_date, class_group_id=class_group.id
    )
    calendar_days = classify_range(from_date, to_date, recesses=recesses)
    non_school = [d for d in calendar_days if not d.is_school_day]
    service_pauses = [d for d in calendar_days if d.is_recess]
    business_count = sum(1 for d in calendar_days if d.is_business_day)
    school_count = sum(1 for d in calendar_days if d.is_school_day)
    sessions = load_sessions(db, class_group.id, from_date, to_date)
    held = [s for s in sessions if (s.status or SessionStatus.HELD) == SessionStatus.HELD]
    cancelled = [
        s
        for s in sessions
        if (s.status or SessionStatus.HELD) in (SessionStatus.CANCELLED, SessionStatus.HOLIDAY)
    ]

    enrollments = list(
        db.scalars(
            select(Enrollment)
            .where(Enrollment.class_group_id == class_group.id)
            .options(joinedload(Enrollment.student))
            .order_by(Enrollment.enrolled_at)
        ).all()
    )
    # alunos que cobriram ao menos um dia do mês ou têm registro
    student_ids: set[UUID] = set()
    for e in enrollments:
        if e.enrolled_at <= to_date and (e.ended_at is None or e.ended_at >= from_date):
            student_ids.add(e.student_id)
    for s in sessions:
        for r in s.records or []:
            student_ids.add(r.student_id)
    students = load_students_map(db, student_ids)
    ordered = sorted(student_ids, key=lambda sid: (students[sid].full_name if sid in students else str(sid)).lower())

    dates = [s.session_date for s in sessions]
    record_map: dict[tuple[UUID, date], AttendanceStatus] = {}
    for s in sessions:
        for r in s.records or []:
            record_map[(r.student_id, s.session_date)] = r.status

    header = ["Aluno"] + [d.strftime("%d/%m") for d in dates] + ["P", "F", "A", "J", "%"]
    rows: list[list[str]] = [header]
    for sid in ordered:
        name = students[sid].full_name if sid in students else str(sid)
        cells = [name]
        counts = {"P": 0, "F": 0, "A": 0, "J": 0}
        for s in sessions:
            st = s.status or SessionStatus.HELD
            if st != SessionStatus.HELD:
                cells.append("—")
                continue
            status = record_map.get((sid, s.session_date))
            letter = STATUS_LETTER.get(status, "") if status else ""
            cells.append(letter)
            if letter in counts:
                counts[letter] += 1
        denom = counts["P"] + counts["A"] + counts["F"]
        pct = f"{round(100 * (counts['P'] + counts['A']) / denom)}%" if denom else "—"
        cells.extend([str(counts["P"]), str(counts["F"]), str(counts["A"]), str(counts["J"]), pct])
        rows.append(cells)

    hours = sum(effective_duration(s, class_group) for s in held) / 60
    teacher_name = teacher_display_name(db, class_group.teacher_id)
    issued_at = datetime.now(timezone.utc).astimezone()
    title = f"Lista de presença — {class_group.name} — {month:02d}/{year}"

    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(A4),
        leftMargin=12 * mm,
        rightMargin=12 * mm,
        topMargin=12 * mm,
        bottomMargin=12 * mm,
    )
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(name="CenterTitle", parent=styles["Heading2"], alignment=TA_CENTER))
    styles.add(ParagraphStyle(name="Small", parent=styles["Normal"], fontSize=8, leading=10))
    story: list[Any] = [
        Paragraph("Musicalizar — Instituto Abda", styles["CenterTitle"]),
        Paragraph(title, styles["Heading3"]),
        Paragraph(
            f"Professor: {teacher_name} · Instrumento: {class_group.instrument_or_subject or '—'} · "
            f"Horário: {class_group.starts_at_local or '—'} · Duração padrão: "
            f"{class_group.duration_minutes or 60} min",
            styles["Small"],
        ),
        Spacer(1, 6),
    ]
    table = Table(rows, repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#354463")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 7),
                ("GRID", (0, 0), (-1, -1), 0.25, colors.grey),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ALIGN", (1, 0), (-1, -1), "CENTER"),
                ("ALIGN", (0, 0), (0, -1), "LEFT"),
            ]
        )
    )
    story.append(table)
    story.append(Spacer(1, 8))
    cancel_txt = "; ".join(
        f"{s.session_date.strftime('%d/%m')} ({SESSION_STATUS_PT.get(s.status, s.status.value)}"
        + (f": {s.status_reason}" if s.status_reason else "")
        + ")"
        for s in cancelled
    ) or "nenhuma"
    story.append(
        Paragraph(
            f"Aulas realizadas: {len(held)} · Canceladas/feriado: {len(cancelled)} ({cancel_txt}) · "
            f"Carga horária do mês: {hours:.1f} h",
            styles["Small"],
        )
    )
    story.append(
        Paragraph(
            f"Calendário Osasco/SP · Dias úteis: {business_count} · "
            f"Dias letivos (turma): {school_count} · Não letivos: {len(non_school)} · "
            f"Pausa de serviço: {len(service_pauses)} dia(s)",
            styles["Small"],
        )
    )
    pause_legend: list[str] = []
    for r in recesses:
        pause_legend.append(
            f"{r.name} ({r.start_date.strftime('%d/%m')}–{r.end_date.strftime('%d/%m')})"
        )
    if pause_legend:
        story.append(
            Paragraph(
                "Pausas deste serviço no mês (não há recesso geral da ONG): "
                + " · ".join(pause_legend),
                styles["Small"],
            )
        )
    legend_items: list[str] = []
    for d in non_school:
        if d.is_weekend and not d.is_holiday and not d.is_recess:
            continue
        kinds = ", ".join(
            m.name
            for m in d.marks
            if m.kind.value != "WEEKEND" or d.is_holiday or d.is_recess
        )
        if not kinds:
            continue
        legend_items.append(f"{d.date.strftime('%d/%m')}: {kinds}")
    if legend_items:
        story.append(
            Paragraph(
                "Feriados / pausas no mês: " + " · ".join(legend_items),
                styles["Small"],
            )
        )
    story.append(
        Paragraph(
            "Fontes: leis federais de feriados; data magna SP; decretos de Osasco. "
            "Pontos facultativos não suspendem aulas automaticamente (Lei 662/1949 art. 3º). "
            "Pausas (~15 dias) são por serviço/turma e constam nesta lista quando cadastradas.",
            styles["Small"],
        )
    )
    story.append(Spacer(1, 14))
    story.append(
        Paragraph(
            "______________________________          ______________________________<br/>"
            "Assinatura do professor                                Assinatura da coordenação",
            styles["Small"],
        )
    )
    story.append(Spacer(1, 8))
    meta_placeholder = Paragraph(
        f"Emitido em {issued_at.strftime('%d/%m/%Y %H:%M')} por {issuer_name} · documento provisório",
        styles["Small"],
    )
    story.append(meta_placeholder)
    doc.build(story)
    raw = buf.getvalue()
    digest = sha256_hex(raw)
    # re-build with hash in footer
    buf2 = io.BytesIO()
    doc2 = SimpleDocTemplate(
        buf2,
        pagesize=landscape(A4),
        leftMargin=12 * mm,
        rightMargin=12 * mm,
        topMargin=12 * mm,
        bottomMargin=12 * mm,
    )
    story2 = story[:-1] + [
        Paragraph(
            f"Emitido em {issued_at.strftime('%d/%m/%Y %H:%M')} por {issuer_name} · "
            f"hash SHA-256: {digest[:16]}…",
            styles["Small"],
        )
    ]
    doc2.build(story2)
    final = buf2.getvalue()
    final_hash = sha256_hex(final)
    filename = f"lista_presenca_{class_group.name}_{year}-{month:02d}.pdf".replace(" ", "_")
    return final, final_hash, filename


def build_class_diary_pdf(
    db: Session,
    *,
    class_group: ClassGroup,
    year: int,
    month: int,
    issuer_name: str,
) -> tuple[bytes, str, str]:
    from_date, to_date = _month_bounds(year, month)
    sessions = load_sessions(db, class_group.id, from_date, to_date)
    teacher_name = teacher_display_name(db, class_group.teacher_id)
    issued_at = datetime.now(timezone.utc).astimezone()

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm, topMargin=14 * mm, bottomMargin=14 * mm)
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(name="CenterTitle", parent=styles["Heading2"], alignment=TA_CENTER))
    styles.add(ParagraphStyle(name="BodyLeft", parent=styles["Normal"], alignment=TA_LEFT, fontSize=9, leading=12))
    story: list[Any] = [
        Paragraph("Musicalizar — Instituto Abda", styles["CenterTitle"]),
        Paragraph(f"Diário de classe — {class_group.name} — {month:02d}/{year}", styles["Heading3"]),
        Paragraph(f"Professor: {teacher_name}", styles["BodyLeft"]),
        Spacer(1, 8),
    ]
    header = ["Data", "Status", "Duração (min)", "Presentes", "Conteúdo / atividade"]
    rows: list[list[Any]] = [header]
    for s in sessions:
        present = sum(
            1
            for r in (s.records or [])
            if r.status in (AttendanceStatus.PRESENT, AttendanceStatus.LATE)
        )
        total = len(s.records or [])
        rows.append(
            [
                s.session_date.strftime("%d/%m/%Y"),
                SESSION_STATUS_PT.get(s.status, str(s.status)),
                str(effective_duration(s, class_group)),
                f"{present}/{total}",
                (s.content or s.notes or "—")[:180],
            ]
        )
    if len(rows) == 1:
        rows.append(["—", "—", "—", "—", "Nenhuma aula no período"])
    table = Table(rows, colWidths=[70, 70, 70, 60, 250])
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#354463")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.25, colors.grey),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    story.append(table)
    story.append(Spacer(1, 12))
    story.append(
        Paragraph(
            f"Emitido em {issued_at.strftime('%d/%m/%Y %H:%M')} por {issuer_name}",
            styles["BodyLeft"],
        )
    )
    doc.build(story)
    raw = buf.getvalue()
    digest = sha256_hex(raw)
    filename = f"diario_{class_group.name}_{year}-{month:02d}.pdf".replace(" ", "_")
    return raw, digest, filename


def build_served_public_pdf(payload: dict[str, Any], issuer_name: str) -> tuple[bytes, str, str]:
    issued_at = datetime.now(timezone.utc).astimezone()
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm, topMargin=14 * mm, bottomMargin=14 * mm)
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(name="CenterTitle", parent=styles["Heading2"], alignment=TA_CENTER))
    story: list[Any] = [
        Paragraph("Musicalizar — Instituto Abda", styles["CenterTitle"]),
        Paragraph("Público atendido", styles["Heading3"]),
        Paragraph(
            f"Período: {payload['from']} a {payload['to']} · "
            f"Beneficiários únicos: {payload['uniqueBeneficiaries']}",
            styles["Normal"],
        ),
        Spacer(1, 8),
        Paragraph("Faixas etárias", styles["Heading4"]),
    ]
    age_rows = [["Faixa", "Qtd"]] + [[k, str(v)] for k, v in payload["ageBuckets"].items()]
    story.append(Table(age_rows, hAlign="LEFT"))
    story.append(Spacer(1, 8))
    story.append(Paragraph("Território (bairro)", styles["Heading4"]))
    terr_rows = [["Território", "Qtd"]] + [
        [k, str(v)] for k, v in list(payload["territoryBuckets"].items())[:40]
    ]
    story.append(Table(terr_rows, hAlign="LEFT"))
    story.append(Spacer(1, 8))
    story.append(Paragraph("Lista nominal (sem CPF)", styles["Heading4"]))
    ben_rows = [["Nome", "Idade", "Bairro", "Presenças", "Turmas"]]
    for b in payload["beneficiaries"]:
        ben_rows.append(
            [
                b["fullName"],
                str(b["age"] if b["age"] is not None else "—"),
                b["neighborhood"],
                str(b["presences"]),
                ", ".join(b["classGroups"])[:60],
            ]
        )
    story.append(Table(ben_rows, repeatRows=1))
    story.append(Spacer(1, 10))
    story.append(
        Paragraph(
            f"Emitido em {issued_at.strftime('%d/%m/%Y %H:%M')} por {issuer_name} · "
            "Critério: ≥1 presença (P ou atraso) em aula realizada.",
            styles["Normal"],
        )
    )
    doc.build(story)
    raw = buf.getvalue()
    return raw, sha256_hex(raw), f"publico_atendido_{payload['from']}_{payload['to']}.pdf"
