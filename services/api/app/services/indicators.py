"""Indicadores contínuos, território e transparência ativa (Onda 3.5–3.7)."""

from __future__ import annotations

import csv
import io
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Any
from uuid import UUID
from zoneinfo import ZoneInfo

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.br_validators import age_from_birth_date
from app.models import AttendanceSession, ClassGroup, Enrollment, Student, User
from app.models.enums import AttendanceStatus, EnrollmentStatus, SessionStatus
from app.services.accountability_reports import age_bucket, effective_duration, sha256_hex
from app.services.student_consent import is_study_authorized
from app.services.territory import cras_for, normalize_city, normalize_neighborhood

LOCAL_TZ = ZoneInfo("America/Sao_Paulo")
PRESENT_LIKE = {AttendanceStatus.PRESENT, AttendanceStatus.LATE}
RISK_STREAK = 3
LAUNCH_DEADLINE_DAYS = 2
SUPPRESS_BELOW = 5
AGE_BUCKET_ORDER = ["0-5", "6-11", "12-14", "15-17", "18-29", "30-59", "60+", "Não informado"]

CRITERIA = {
    "attended": "Atendido: ≥1 presença (P ou atraso) em aula realizada (HELD) no período.",
    "validClass": "Aula válida: status HELD (realizada).",
    "frequency": "Frequência: (P + atraso) / (P + atraso + falta); falta justificada fora do denominador.",
    "punctuality": f"Lançamento pontual: chamada registrada até {LAUNCH_DEADLINE_DAYS} dias após a data da aula.",
    "risk": f"Em risco: {RISK_STREAK} ou mais faltas seguidas nas últimas aulas realizadas da turma.",
}


def scoped_class_groups(
    db: Session, accessible_class_ids: set[UUID] | None, class_group_id: UUID | None = None
) -> list[ClassGroup]:
    q = select(ClassGroup).order_by(ClassGroup.name)
    if class_group_id:
        q = q.where(ClassGroup.id == class_group_id)
    rows = list(db.scalars(q).all())
    if accessible_class_ids is not None:
        rows = [c for c in rows if c.id in accessible_class_ids]
    return rows


def _sessions(db: Session, class_ids: list[UUID], from_date: date, to_date: date) -> list[AttendanceSession]:
    if not class_ids:
        return []
    return list(
        db.scalars(
            select(AttendanceSession)
            .where(
                AttendanceSession.class_group_id.in_(class_ids),
                AttendanceSession.session_date >= from_date,
                AttendanceSession.session_date <= to_date,
            )
            .options(joinedload(AttendanceSession.records))
            .order_by(AttendanceSession.session_date.asc())
        )
        .unique()
        .all()
    )


def _enrollments(db: Session, class_ids: list[UUID]) -> list[Enrollment]:
    if not class_ids:
        return []
    return list(
        db.scalars(
            select(Enrollment)
            .where(Enrollment.class_group_id.in_(class_ids))
            .options(joinedload(Enrollment.student))
        ).all()
    )


def _is_current_at(e: Enrollment, day: date) -> bool:
    return e.enrolled_at <= day and (e.ended_at is None or e.ended_at > day)


def _launched_on_time(s: AttendanceSession) -> bool:
    created = s.created_at
    if created.tzinfo is None:
        created = created.replace(tzinfo=timezone.utc)
    return created.astimezone(LOCAL_TZ).date() <= s.session_date + timedelta(days=LAUNCH_DEADLINE_DAYS)


def _pct(num: float, den: float) -> float | None:
    return round(100 * num / den, 1) if den else None


def _completeness(students: list[Student], today: date) -> dict[str, Any]:
    fields = {
        "birthDate": lambda s: s.birth_date is not None,
        "phone": lambda s: bool(s.phone_e164),
        "address": lambda s: bool(s.address_neighborhood and s.cep),
        "consent": is_study_authorized,
        "guardian": lambda s: (
            s.birth_date is None
            or age_from_birth_date(s.birth_date, today) >= 18
            or bool(s.guardian_name and s.guardian_phone_e164)
        ),
    }
    total = len(students)
    per_field = {k: _pct(sum(1 for s in students if fn(s)), total) for k, fn in fields.items()}
    complete = sum(1 for s in students if all(fn(s) for fn in fields.values()))
    return {"students": total, "completePct": _pct(complete, total), "fields": per_field}


def build_indicators(
    db: Session,
    *,
    from_date: date,
    to_date: date,
    accessible_class_ids: set[UUID] | None,
    class_group_id: UUID | None = None,
    threshold: int = 75,
) -> dict[str, Any]:
    classes = scoped_class_groups(db, accessible_class_ids, class_group_id)
    class_ids = [c.id for c in classes]
    by_class = {c.id: c for c in classes}
    sessions = _sessions(db, class_ids, from_date, to_date)
    enrollments = _enrollments(db, class_ids)

    held = [s for s in sessions if s.status == SessionStatus.HELD]
    not_held = [s for s in sessions if s.status in (SessionStatus.CANCELLED, SessionStatus.HOLIDAY)]

    counts: dict[UUID, dict[str, int]] = defaultdict(lambda: {"P": 0, "F": 0})
    class_counts: dict[UUID, dict[UUID, dict[str, int]]] = defaultdict(lambda: defaultdict(lambda: {"P": 0, "F": 0}))
    hours_offered = 0.0
    student_hours = 0.0
    class_hours: dict[UUID, float] = defaultdict(float)
    history: dict[tuple[UUID, UUID], list[AttendanceStatus]] = defaultdict(list)
    for s in held:
        duration = effective_duration(s, by_class[s.class_group_id])
        hours_offered += duration / 60
        class_hours[s.class_group_id] += duration / 60
        for r in s.records or []:
            history[(r.student_id, s.class_group_id)].append(r.status)
            if r.status in PRESENT_LIKE:
                counts[r.student_id]["P"] += 1
                class_counts[s.class_group_id][r.student_id]["P"] += 1
                student_hours += duration / 60
            elif r.status == AttendanceStatus.ABSENT:
                counts[r.student_id]["F"] += 1
                class_counts[s.class_group_id][r.student_id]["F"] += 1

    freqs = [c["P"] / (c["P"] + c["F"]) for c in counts.values() if c["P"] + c["F"]]
    attended = {sid for sid, c in counts.items() if c["P"] > 0}

    current_end = [e for e in enrollments if _is_current_at(e, to_date)]
    current_start = [e for e in enrollments if _is_current_at(e, from_date)]
    new = [e for e in enrollments if from_date <= e.enrolled_at <= to_date]
    ended = [e for e in enrollments if e.ended_at and from_date <= e.ended_at <= to_date]
    dropped = [e for e in ended if e.end_reason and e.end_reason.value == "DROPPED"]
    end_reasons: dict[str, int] = defaultdict(int)
    for e in ended:
        end_reasons[e.end_reason.value if e.end_reason else "NOT_INFORMED"] += 1

    current_pairs = {(e.student_id, e.class_group_id) for e in current_end}
    students_by_id = {e.student_id: e.student for e in enrollments}
    at_risk: list[dict[str, Any]] = []
    for (sid, cid), statuses in history.items():
        if (sid, cid) not in current_pairs:
            continue
        streak = 0
        for st in reversed(statuses):
            if st != AttendanceStatus.ABSENT:
                break
            streak += 1
        if streak >= RISK_STREAK:
            student = students_by_id.get(sid)
            at_risk.append(
                {
                    "studentId": str(sid),
                    "studentName": student.full_name if student else str(sid),
                    "classGroupId": str(cid),
                    "classGroupName": by_class[cid].name,
                    "absenceStreak": streak,
                }
            )
    at_risk.sort(key=lambda r: (-r["absenceStreak"], r["studentName"].lower()))

    on_time = sum(1 for s in sessions if _launched_on_time(s))
    active_students = list({e.student_id: e.student for e in current_end if e.student}.values())

    teacher_names = {
        u.id: u.display_name
        for u in db.scalars(select(User).where(User.id.in_({c.teacher_id for c in classes}))).all()
    } if classes else {}
    per_class: list[dict[str, Any]] = []
    for c in classes:
        c_sessions = [s for s in sessions if s.class_group_id == c.id]
        c_held = [s for s in c_sessions if s.status == SessionStatus.HELD]
        c_freqs = [v["P"] / (v["P"] + v["F"]) for v in class_counts[c.id].values() if v["P"] + v["F"]]
        per_class.append(
            {
                "classGroupId": str(c.id),
                "name": c.name,
                "instrument": c.instrument_or_subject,
                "teacherName": teacher_names.get(c.teacher_id),
                "heldSessions": len(c_held),
                "cancelledSessions": sum(
                    1 for s in c_sessions if s.status in (SessionStatus.CANCELLED, SessionStatus.HOLIDAY)
                ),
                "hoursOffered": round(class_hours[c.id], 1),
                "currentEnrollments": sum(1 for e in current_end if e.class_group_id == c.id),
                "attended": sum(1 for v in class_counts[c.id].values() if v["P"] > 0),
                "avgFrequencyPct": _pct(sum(c_freqs), len(c_freqs)),
                "content": [
                    {"date": s.session_date.isoformat(), "content": s.content or s.notes or ""}
                    for s in c_held
                    if s.content or s.notes
                ],
            }
        )

    return {
        "from": from_date.isoformat(),
        "to": to_date.isoformat(),
        "threshold": threshold,
        "uniqueBeneficiaries": len(attended),
        "classGroups": len(classes),
        "sessions": {
            "held": len(held),
            "cancelled": len(not_held),
            "makeup": sum(1 for s in sessions if s.status == SessionStatus.MAKEUP),
        },
        "hoursOffered": round(hours_offered, 1),
        "studentHours": round(student_hours, 1),
        "enrollments": {
            "currentAtStart": len(current_start),
            "currentAtEnd": len(current_end),
            "pausedNow": sum(1 for e in current_end if e.status == EnrollmentStatus.PAUSED),
            "new": len(new),
            "ended": len(ended),
            "endReasons": dict(end_reasons),
            "dropoutRatePct": _pct(len(dropped), len(current_start) + len(new)),
        },
        "frequency": {
            "avgPct": _pct(sum(freqs), len(freqs)),
            "aboveThresholdPct": _pct(sum(1 for f in freqs if f * 100 >= threshold), len(freqs)),
            "studentsMeasured": len(freqs),
        },
        "punctuality": {
            "sessions": len(sessions),
            "onTime": on_time,
            "onTimePct": _pct(on_time, len(sessions)),
        },
        "atRisk": at_risk,
        "completeness": _completeness(active_students, to_date),
        "perClass": per_class,
        "criteria": CRITERIA,
    }


def _attended_students(
    db: Session, from_date: date, to_date: date, accessible_class_ids: set[UUID] | None
) -> list[Student]:
    classes = scoped_class_groups(db, accessible_class_ids)
    held = [s for s in _sessions(db, [c.id for c in classes], from_date, to_date) if s.status == SessionStatus.HELD]
    ids = {r.student_id for s in held for r in (s.records or []) if r.status in PRESENT_LIKE}
    if not ids:
        return []
    return list(db.scalars(select(Student).where(Student.id.in_(ids))).all())


def build_territory(
    db: Session, *, from_date: date, to_date: date, accessible_class_ids: set[UUID] | None
) -> dict[str, Any]:
    students = _attended_students(db, from_date, to_date, accessible_class_ids)
    buckets: dict[tuple[str, str], int] = defaultdict(int)
    for s in students:
        buckets[(normalize_neighborhood(s.address_neighborhood), normalize_city(s.address_city))] += 1
    total = len(students)
    rows = [
        {
            "neighborhood": nb,
            "city": city,
            "cras": cras_for(nb),
            "beneficiaries": n,
            "sharePct": _pct(n, total),
        }
        for (nb, city), n in sorted(buckets.items(), key=lambda kv: (-kv[1], kv[0]))
    ]
    by_cras: dict[str, int] = defaultdict(int)
    for r in rows:
        by_cras[r["cras"]] += r["beneficiaries"]
    return {
        "from": from_date.isoformat(),
        "to": to_date.isoformat(),
        "uniqueBeneficiaries": total,
        "rows": rows,
        "byCras": dict(sorted(by_cras.items(), key=lambda kv: -kv[1])),
    }


def territory_csv(payload: dict[str, Any]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["bairro", "cidade", "cras", "beneficiarios", "percentual"])
    for r in payload["rows"]:
        writer.writerow([r["neighborhood"], r["city"], r["cras"], r["beneficiaries"], r["sharePct"]])
    return buf.getvalue()


def _suppress(value: int) -> int | None:
    return value if value == 0 or value >= SUPPRESS_BELOW else None


def build_public_transparency(db: Session, *, year: int, today: date | None = None) -> dict[str, Any]:
    today = today or date.today()
    from_date = date(year, 1, 1)
    to_date = min(date(year, 12, 31), today)
    ind = build_indicators(db, from_date=from_date, to_date=to_date, accessible_class_ids=None)
    students = _attended_students(db, from_date, to_date, None)

    ages: dict[str, int] = defaultdict(int)
    territories: dict[str, int] = defaultdict(int)
    for s in students:
        age = age_from_birth_date(s.birth_date, to_date) if s.birth_date else None
        ages[age_bucket(age)] += 1
        territories[normalize_neighborhood(s.address_neighborhood)] += 1

    instruments: dict[str, int] = defaultdict(int)
    for c in ind["perClass"]:
        if c["heldSessions"]:
            instruments[c["instrument"] or "Outros"] += 1

    return {
        "year": year,
        "periodEnd": to_date.isoformat(),
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "suppressedBelow": SUPPRESS_BELOW,
        "uniqueBeneficiaries": _suppress(ind["uniqueBeneficiaries"]),
        "heldSessions": ind["sessions"]["held"],
        "hoursOffered": ind["hoursOffered"],
        "studentHours": ind["studentHours"],
        "avgFrequencyPct": ind["frequency"]["avgPct"],
        "activeClassesByInstrument": dict(sorted(instruments.items())),
        "ageBuckets": {k: _suppress(ages[k]) for k in AGE_BUCKET_ORDER if k in ages},
        "territoryBuckets": {
            k: _suppress(v) for k, v in sorted(territories.items(), key=lambda kv: (-kv[1], kv[0]))
        },
        "criteria": {"attended": CRITERIA["attended"], "frequency": CRITERIA["frequency"]},
    }


def _pdf_styles():
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(name="CenterTitle", parent=styles["Heading2"], alignment=TA_CENTER))
    styles.add(ParagraphStyle(name="Small", parent=styles["Normal"], fontSize=8, leading=10))
    return styles


def _styled_table(rows: list[list[Any]], col_widths: list[float] | None = None) -> Table:
    table = Table(rows, colWidths=col_widths, repeatRows=1, hAlign="LEFT")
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
    return table


def _fmt(v: Any, suffix: str = "") -> str:
    if v is None:
        return "—"
    return f"{v}{suffix}"


def build_indicators_pdf(payload: dict[str, Any], issuer_name: str) -> tuple[bytes, str, str]:
    styles = _pdf_styles()
    issued_at = datetime.now(timezone.utc).astimezone(LOCAL_TZ)
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm, topMargin=14 * mm, bottomMargin=14 * mm)
    enr = payload["enrollments"]
    freq = payload["frequency"]
    kpis = [
        ["Indicador", "Valor"],
        ["Beneficiários únicos atendidos", str(payload["uniqueBeneficiaries"])],
        ["Turmas no escopo", str(payload["classGroups"])],
        ["Aulas realizadas / canceladas", f"{payload['sessions']['held']} / {payload['sessions']['cancelled']}"],
        ["Carga horária ofertada", f"{payload['hoursOffered']} h"],
        ["Horas-aluno", f"{payload['studentHours']} h"],
        ["Matrículas vigentes (início → fim)", f"{enr['currentAtStart']} → {enr['currentAtEnd']}"],
        ["Ingressos / encerramentos", f"{enr['new']} / {enr['ended']}"],
        ["Taxa de evasão (desistência)", _fmt(enr["dropoutRatePct"], "%")],
        ["Frequência média", _fmt(freq["avgPct"], "%")],
        [f"Alunos com frequência ≥ {payload['threshold']}%", _fmt(freq["aboveThresholdPct"], "%")],
        ["Lançamento pontual da chamada", _fmt(payload["punctuality"]["onTimePct"], "%")],
        ["Alunos em risco (faltas seguidas)", str(len(payload["atRisk"]))],
        ["Completude cadastral (matrículas vigentes)", _fmt(payload["completeness"]["completePct"], "%")],
    ]
    class_rows: list[list[Any]] = [["Turma", "Professor", "Aulas", "Horas", "Vigentes", "Atendidos", "Freq."]]
    for c in payload["perClass"]:
        class_rows.append(
            [
                c["name"],
                c["teacherName"] or "—",
                str(c["heldSessions"]),
                str(c["hoursOffered"]),
                str(c["currentEnrollments"]),
                str(c["attended"]),
                _fmt(c["avgFrequencyPct"], "%"),
            ]
        )
    story: list[Any] = [
        Paragraph("Musicalizar — Instituto Abda", styles["CenterTitle"]),
        Paragraph(f"Painel executivo de indicadores — {payload['from']} a {payload['to']}", styles["Heading3"]),
        Spacer(1, 6),
        _styled_table(kpis, [110 * mm, 60 * mm]),
        Spacer(1, 10),
        Paragraph("Por turma", styles["Heading4"]),
        _styled_table(class_rows),
        Spacer(1, 10),
        Paragraph("Critérios", styles["Heading4"]),
    ]
    story.extend(Paragraph(text, styles["Small"]) for text in payload["criteria"].values())
    story.append(Spacer(1, 8))
    story.append(Paragraph(f"Emitido em {issued_at.strftime('%d/%m/%Y %H:%M')} por {issuer_name}", styles["Small"]))
    doc.build(story)
    raw = buf.getvalue()
    return raw, sha256_hex(raw), f"indicadores_{payload['from']}_{payload['to']}.pdf"


def build_transparency_pdf(payload: dict[str, Any]) -> tuple[bytes, str, str]:
    styles = _pdf_styles()
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm, topMargin=14 * mm, bottomMargin=14 * mm)

    def show(v: int | None) -> str:
        return f"< {payload['suppressedBelow']}" if v is None else str(v)

    story: list[Any] = [
        Paragraph("Musicalizar — Instituto Abda", styles["CenterTitle"]),
        Paragraph(f"Transparência ativa — {payload['year']} (até {payload['periodEnd']})", styles["Heading3"]),
        Spacer(1, 6),
        _styled_table(
            [
                ["Indicador", "Valor"],
                ["Beneficiários atendidos", show(payload["uniqueBeneficiaries"])],
                ["Aulas realizadas", str(payload["heldSessions"])],
                ["Carga horária ofertada", f"{payload['hoursOffered']} h"],
                ["Horas-aluno", f"{payload['studentHours']} h"],
                ["Frequência média", _fmt(payload["avgFrequencyPct"], "%")],
            ],
            [110 * mm, 60 * mm],
        ),
        Spacer(1, 8),
        Paragraph("Turmas ativas por instrumento", styles["Heading4"]),
        _styled_table([["Instrumento", "Turmas"]] + [[k, str(v)] for k, v in payload["activeClassesByInstrument"].items()]),
        Spacer(1, 8),
        Paragraph("Faixa etária", styles["Heading4"]),
        _styled_table([["Faixa", "Beneficiários"]] + [[k, show(v)] for k, v in payload["ageBuckets"].items()]),
        Spacer(1, 8),
        Paragraph("Território (bairro)", styles["Heading4"]),
        _styled_table([["Bairro", "Beneficiários"]] + [[k, show(v)] for k, v in payload["territoryBuckets"].items()]),
        Spacer(1, 8),
        Paragraph(
            f"Dados agregados, sem identificação. Contagens entre 1 e {payload['suppressedBelow'] - 1} "
            "são suprimidas para proteger crianças e adolescentes (LGPD art. 14 / ECA).",
            styles["Small"],
        ),
    ]
    story.extend(Paragraph(text, styles["Small"]) for text in payload["criteria"].values())
    doc.build(story)
    raw = buf.getvalue()
    return raw, sha256_hex(raw), f"transparencia_{payload['year']}.pdf"
