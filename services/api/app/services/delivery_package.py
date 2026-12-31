"""Relatório de execução do objeto (DOCX) e pacote ZIP de entrega (Onda 3.1–3.3)."""

from __future__ import annotations

import io
import json
import re
import zipfile
from datetime import date, datetime, timezone
from typing import Any
from uuid import UUID

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt, RGBColor
from sqlalchemy.orm import Session

from app.models import ClassGroup
from app.services.accountability_reports import (
    build_attendance_csv,
    build_attendance_sheet_pdf,
    build_class_diary_pdf,
    build_served_public,
    build_served_public_pdf,
    load_sessions,
    month_bounds,
    served_public_csv,
    sha256_hex,
)
from app.services.indicators import (
    LOCAL_TZ,
    RISK_STREAK,
    build_indicators,
    build_indicators_pdf,
    build_territory,
    scoped_class_groups,
    territory_csv,
)
from app.services.pdf_signing import sign_pdf, signing_configured

MAX_PACKAGE_DAYS = 366
CONTENT_ROWS_PER_CLASS = 20
PLACEHOLDER = "[preencher]"


def months_in_range(from_date: date, to_date: date) -> list[tuple[int, int]]:
    out: list[tuple[int, int]] = []
    y, m = from_date.year, from_date.month
    while (y, m) <= (to_date.year, to_date.month):
        out.append((y, m))
        m += 1
        if m > 12:
            y, m = y + 1, 1
    return out


def _fmt_pct(v: float | None) -> str:
    return "—" if v is None else f"{v}%"


def _table(doc: Document, rows: list[list[str]]) -> None:
    table = doc.add_table(rows=len(rows), cols=len(rows[0]))
    table.style = "Light Grid Accent 1"
    for i, row in enumerate(rows):
        for j, value in enumerate(row):
            cell = table.cell(i, j)
            cell.text = value
            if i == 0:
                for run in cell.paragraphs[0].runs:
                    run.bold = True


def build_execution_report_docx(
    payload: dict[str, Any],
    territory: dict[str, Any],
    *,
    issuer_name: str,
    evidence_files: list[str] | None = None,
) -> tuple[bytes, str]:
    doc = Document()
    styles = doc.styles["Normal"]
    styles.font.name = "Calibri"
    styles.font.size = Pt(11)

    title = doc.add_heading("Relatório de Execução do Objeto", level=0)
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    sub = doc.add_paragraph("Musicalizar — Instituto Abda · Rascunho gerado pelo sistema (editável)")
    sub.alignment = WD_ALIGN_PARAGRAPH.CENTER

    doc.add_heading("1. Identificação", level=1)
    _table(
        doc,
        [
            ["Campo", "Valor"],
            ["Organização", "Instituto Abda — Projeto Musicalizar"],
            ["Instrumento / parceria", PLACEHOLDER],
            ["Concedente", PLACEHOLDER],
            ["Período do relatório", f"{payload['from']} a {payload['to']}"],
            ["Local de execução", "Osasco - SP"],
            ["Responsável pelo relatório", issuer_name],
        ],
    )

    doc.add_heading("2. Síntese da execução", level=1)
    enr = payload["enrollments"]
    freq = payload["frequency"]
    _table(
        doc,
        [
            ["Indicador", "Realizado no período"],
            ["Beneficiários únicos atendidos", str(payload["uniqueBeneficiaries"])],
            ["Turmas", str(payload["classGroups"])],
            ["Aulas realizadas", str(payload["sessions"]["held"])],
            ["Aulas canceladas / feriado", str(payload["sessions"]["cancelled"])],
            ["Carga horária ofertada", f"{payload['hoursOffered']} h"],
            ["Horas-aluno", f"{payload['studentHours']} h"],
            ["Matrículas vigentes ao fim do período", str(enr["currentAtEnd"])],
            ["Ingressos / encerramentos", f"{enr['new']} / {enr['ended']}"],
            ["Frequência média", _fmt_pct(freq["avgPct"])],
            [f"Alunos com frequência ≥ {payload['threshold']}%", _fmt_pct(freq["aboveThresholdPct"])],
        ],
    )

    doc.add_heading("3. Metas — previsto × realizado", level=1)
    doc.add_paragraph(
        "Preencher as metas conforme o plano de trabalho do instrumento. "
        "Os valores realizados acima podem ser usados como apuração."
    )
    _table(
        doc,
        [
            ["Meta / indicador do plano", "Previsto", "Realizado", "Meio de verificação"],
            [PLACEHOLDER, PLACEHOLDER, PLACEHOLDER, "Listas de presença e diário de classe"],
            [PLACEHOLDER, PLACEHOLDER, PLACEHOLDER, PLACEHOLDER],
        ],
    )

    doc.add_heading("4. Atividades realizadas por turma", level=1)
    for c in payload["perClass"]:
        doc.add_heading(f"{c['name']} — {c['instrument'] or 'sem instrumento'}", level=2)
        doc.add_paragraph(
            f"Professor: {c['teacherName'] or '—'} · Aulas realizadas: {c['heldSessions']} · "
            f"Carga horária: {c['hoursOffered']} h · Matrículas vigentes: {c['currentEnrollments']} · "
            f"Atendidos: {c['attended']} · Frequência média: {_fmt_pct(c['avgFrequencyPct'])}"
        )
        contents = c["content"][:CONTENT_ROWS_PER_CLASS]
        if contents:
            _table(doc, [["Data", "Conteúdo / atividade"]] + [[r["date"], r["content"]] for r in contents])
            if len(c["content"]) > CONTENT_ROWS_PER_CLASS:
                doc.add_paragraph(
                    f"(+{len(c['content']) - CONTENT_ROWS_PER_CLASS} aulas — ver diário de classe anexo)"
                )
        else:
            doc.add_paragraph("Sem conteúdo registrado nas chamadas do período.")

    doc.add_heading("5. Público atendido", level=1)
    doc.add_paragraph(payload["criteria"]["attended"])
    if territory["rows"]:
        _table(
            doc,
            [["Bairro", "Cidade", "CRAS", "Beneficiários"]]
            + [[r["neighborhood"], r["city"], r["cras"], str(r["beneficiaries"])] for r in territory["rows"][:30]],
        )

    doc.add_heading("6. Dificuldades, ajustes e ações corretivas", level=1)
    doc.add_paragraph(PLACEHOLDER)
    if payload["atRisk"]:
        doc.add_paragraph(
            f"{len(payload['atRisk'])} aluno(s) em risco ({RISK_STREAK}+ faltas seguidas) "
            "— descrever a busca ativa realizada."
        )

    doc.add_heading("7. Meios de verificação anexos", level=1)
    for name in evidence_files or ["Listas de presença mensais (PDF)", "Diários de classe (PDF)", "Frequência (CSV)"]:
        doc.add_paragraph(name, style="List Bullet")

    doc.add_heading("Critérios adotados", level=2)
    for text in payload["criteria"].values():
        p = doc.add_paragraph(text)
        for run in p.runs:
            run.font.size = Pt(9)
            run.font.color.rgb = RGBColor(0x55, 0x55, 0x55)

    doc.add_paragraph()
    doc.add_paragraph("_______________________________          _______________________________")
    doc.add_paragraph("Coordenação do projeto                                 Representante legal")

    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue(), f"relatorio_execucao_{payload['from']}_{payload['to']}.docx"


def _safe_name(name: str) -> str:
    return re.sub(r"[^\w.\-]+", "_", name, flags=re.UNICODE).strip("_")


def _signed(pdf: bytes, sign: bool, reason: str) -> bytes:
    return sign_pdf(pdf, reason=reason) if sign else pdf


def build_delivery_package(
    db: Session,
    *,
    from_date: date,
    to_date: date,
    accessible_class_ids: set[UUID] | None,
    class_group_id: UUID | None,
    issuer_name: str,
    issuer_email: str,
) -> tuple[bytes, dict[str, Any], str]:
    sign = signing_configured()
    files: dict[str, bytes] = {}
    classes: list[ClassGroup] = scoped_class_groups(db, accessible_class_ids, class_group_id)
    for cg in classes:
        folder = f"turmas/{_safe_name(cg.name)}"
        for year, month in months_in_range(from_date, to_date):
            m_start, m_end = month_bounds(year, month)
            if not load_sessions(db, cg.id, max(m_start, from_date), min(m_end, to_date)):
                continue
            sheet, _, sheet_name = build_attendance_sheet_pdf(
                db, class_group=cg, year=year, month=month, issuer_name=issuer_name
            )
            diary, _, diary_name = build_class_diary_pdf(
                db, class_group=cg, year=year, month=month, issuer_name=issuer_name
            )
            files[f"{folder}/{_safe_name(sheet_name)}"] = _signed(sheet, sign, "Lista de presença — prestação de contas")
            files[f"{folder}/{_safe_name(diary_name)}"] = _signed(diary, sign, "Diário de classe — prestação de contas")

    scope_ids = {c.id for c in classes}
    csv_body, csv_name = build_attendance_csv(
        db, class_group_id=class_group_id, from_date=from_date, to_date=to_date, accessible_class_ids=scope_ids
    )
    files[f"frequencia/{csv_name}"] = csv_body.encode("utf-8")

    served = build_served_public(db, from_date=from_date, to_date=to_date, accessible_class_ids=scope_ids)
    served_pdf, _, served_name = build_served_public_pdf(served, issuer_name=issuer_name)
    files[f"publico/{served_name}"] = _signed(served_pdf, sign, "Público atendido — prestação de contas")
    files[f"publico/{served_name.replace('.pdf', '.csv')}"] = served_public_csv(served).encode("utf-8")

    territory = build_territory(db, from_date=from_date, to_date=to_date, accessible_class_ids=scope_ids)
    files[f"publico/territorio_{from_date}_{to_date}.csv"] = territory_csv(territory).encode("utf-8")

    indicators = build_indicators(
        db, from_date=from_date, to_date=to_date, accessible_class_ids=scope_ids, class_group_id=class_group_id
    )
    ind_pdf, _, ind_name = build_indicators_pdf(indicators, issuer_name)
    files[f"indicadores/{ind_name}"] = _signed(ind_pdf, sign, "Painel de indicadores — prestação de contas")

    docx_bytes, docx_name = build_execution_report_docx(
        indicators, territory, issuer_name=issuer_name, evidence_files=sorted(files)
    )
    files[docx_name] = docx_bytes

    generated_at = datetime.now(timezone.utc)
    manifest = {
        "schema": "musicalizar-abda/delivery-package@1",
        "organization": "Instituto Abda — Projeto Musicalizar",
        "period": {"from": from_date.isoformat(), "to": to_date.isoformat()},
        "scope": {
            "classGroupId": str(class_group_id) if class_group_id else None,
            "classGroups": [c.name for c in classes],
        },
        "generatedAt": generated_at.isoformat(),
        "issuer": {"name": issuer_name, "email": issuer_email},
        "pdfSigned": sign,
        "hashAlgorithm": "SHA-256",
        "files": [
            {"path": path, "bytes": len(data), "sha256": sha256_hex(data)} for path, data in sorted(files.items())
        ],
        "criteria": indicators["criteria"],
    }
    manifest_bytes = json.dumps(manifest, ensure_ascii=False, indent=2).encode("utf-8")
    manifest_hash = sha256_hex(manifest_bytes)
    readme = (
        "Pacote de prestação de contas — Musicalizar / Instituto Abda\n\n"
        f"Período: {from_date.isoformat()} a {to_date.isoformat()}\n"
        f"Gerado em: {generated_at.astimezone(LOCAL_TZ).strftime('%d/%m/%Y %H:%M')} por {issuer_name}\n"
        f"PDFs assinados digitalmente (PAdES): {'sim' if sign else 'não'}\n\n"
        "Integridade: cada arquivo tem o SHA-256 listado em manifest.json.\n"
        f"SHA-256 do manifest.json: {manifest_hash}\n"
        "Verificação: sha256sum <arquivo> (Linux) ou shasum -a 256 <arquivo> (macOS).\n"
    )

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for path, data in sorted(files.items()):
            zf.writestr(path, data)
        zf.writestr("manifest.json", manifest_bytes)
        zf.writestr("manifest.sha256", f"{manifest_hash}  manifest.json\n")
        zf.writestr("LEIA-ME.txt", readme)
    manifest["manifestSha256"] = manifest_hash
    filename = f"pacote_prestacao_{from_date.isoformat()}_{to_date.isoformat()}.zip"
    return buf.getvalue(), manifest, filename
