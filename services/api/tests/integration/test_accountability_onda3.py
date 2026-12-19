"""Onda 3 — indicadores, território, relatório DOCX, pacote ZIP, retenção, transparência e assinatura."""

from __future__ import annotations

import hashlib
import io
import json
import uuid
import zipfile
from collections.abc import Callable
from datetime import date, datetime, timedelta, timezone

import pytest
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import pkcs12
from cryptography.x509.oid import NameOID
from docx import Document
from fastapi.testclient import TestClient
from pyhanko.pdf_utils.reader import PdfFileReader
from pyhanko.sign.validation import validate_pdf_signature
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import AttendanceRecord, AttendanceSession, ClassGroup, Enrollment, Student
from app.models.enums import AttendanceStatus, EnrollmentEndReason, EnrollmentStatus, SessionStatus
from tests.conftest import auth_header

pytestmark = pytest.mark.integration


def _student(client: TestClient, headers: dict[str, str], cpf: str, neighborhood: str) -> str:
    name = f"Aluno O3 {cpf[-4:]}"
    res = client.post(
        "/api/v1/students",
        headers=headers,
        json={
            "fullName": name,
            "cpf": cpf,
            "birthDate": "2000-01-01",
            "phoneE164": "+5511976543210",
            "lgpdConsent": True,
            "enrollmentConsent": True,
            "consentSignerRole": "SELF",
            "consentSignedPlace": "Osasco - SP",
            "signerFullName": name,
            "instituteRepresentativeName": "Coord Abda",
            "addressNeighborhood": neighborhood,
            "addressCity": "osasco",
            "addressUf": "SP",
            "cep": "06093000",
            "addressStreet": "Rua A",
            "addressNumber": "100",
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["data"]["id"]


def _class(client: TestClient, headers: dict[str, str], teacher_id: uuid.UUID, label: str) -> str:
    res = client.post(
        "/api/v1/class-groups",
        headers=headers,
        json={
            "name": f"{label} {uuid.uuid4().hex[:6]}",
            "instrumentOrSubject": label,
            "durationMinutes": 60,
            "teacherId": str(teacher_id),
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["data"]["id"]


def _enroll(client: TestClient, headers: dict[str, str], class_id: str, student_id: str) -> None:
    res = client.post(
        f"/api/v1/class-groups/{class_id}/enrollments",
        headers=headers,
        json={"studentId": student_id, "enrolledAt": (date.today() - timedelta(days=30)).isoformat()},
    )
    assert res.status_code == 201, res.text


def _session(client: TestClient, headers: dict[str, str], class_id: str, day: date, records: list[dict]) -> None:
    res = client.post(
        f"/api/v1/class-groups/{class_id}/attendance-sessions",
        headers=headers,
        json={"sessionDate": day.isoformat(), "status": "HELD", "content": f"Aula {day}", "records": records},
    )
    assert res.status_code == 201, res.text


@pytest.fixture()
def scenario(client: TestClient, staff_coord, teacher_user, cpf_pool: Callable[[], str]):
    headers = auth_header(client, staff_coord.email, "CoordTest1!")
    class_a = _class(client, headers, teacher_user.id, "Violino")
    class_b = _class(client, headers, staff_coord.id, "Piano")
    s1 = _student(client, headers, cpf_pool(), "jd piratininga")
    s2 = _student(client, headers, cpf_pool(), "Centro")
    s3 = _student(client, headers, cpf_pool(), "Jardim Piratininga")
    for cid, sid in ((class_a, s1), (class_a, s2), (class_b, s3)):
        _enroll(client, headers, cid, sid)
    days = [date.today() - timedelta(days=d) for d in (2, 1, 0)]
    for day in days:
        _session(
            client,
            headers,
            class_a,
            day,
            [{"studentId": s1, "status": "PRESENT"}, {"studentId": s2, "status": "ABSENT"}],
        )
    _session(client, headers, class_b, days[-1], [{"studentId": s3, "status": "PRESENT"}])
    return {
        "headers": headers,
        "teacherHeaders": auth_header(client, teacher_user.email, "TeacherT1!"),
        "classA": class_a,
        "classB": class_b,
        "students": (s1, s2, s3),
        "days": days,
        "from": (date.today() - timedelta(days=5)).isoformat(),
        "to": date.today().isoformat(),
    }


def test_indicators_risk_and_teacher_isolation(client: TestClient, scenario):
    qs = f"from={scenario['from']}&to={scenario['to']}"
    res = client.get(f"/api/v1/accountability/indicators?{qs}", headers=scenario["headers"])
    assert res.status_code == 200, res.text
    data = res.json()["data"]
    assert data["uniqueBeneficiaries"] == 2
    assert data["sessions"]["held"] == 4
    assert data["hoursOffered"] == 4.0
    assert data["studentHours"] == 4.0
    assert data["punctuality"]["onTimePct"] == 100.0
    assert [r["studentId"] for r in data["atRisk"]] == [scenario["students"][1]]
    assert data["atRisk"][0]["absenceStreak"] == 3
    assert data["completeness"]["completePct"] == 100.0

    teacher = client.get(f"/api/v1/accountability/indicators?{qs}", headers=scenario["teacherHeaders"]).json()["data"]
    assert teacher["classGroups"] == 1
    assert teacher["uniqueBeneficiaries"] == 1

    pdf = client.get(f"/api/v1/accountability/indicators?{qs}&format=pdf", headers=scenario["headers"])
    assert pdf.status_code == 200
    assert pdf.content[:4] == b"%PDF"


def test_territory_normalizes_neighborhoods(client: TestClient, scenario):
    qs = f"from={scenario['from']}&to={scenario['to']}"
    data = client.get(f"/api/v1/accountability/territory?{qs}", headers=scenario["headers"]).json()["data"]
    assert data["rows"][0] == {
        "neighborhood": "Jardim Piratininga",
        "city": "Osasco",
        "cras": "Não mapeado",
        "beneficiaries": 2,
        "sharePct": 100.0,
    }
    csv_res = client.get(f"/api/v1/accountability/territory?{qs}&format=csv", headers=scenario["headers"])
    assert "Jardim Piratininga" in csv_res.text


def test_execution_report_docx(client: TestClient, scenario):
    qs = f"from={scenario['from']}&to={scenario['to']}"
    res = client.get(f"/api/v1/accountability/execution-report.docx?{qs}", headers=scenario["headers"])
    assert res.status_code == 200, res.text
    doc = Document(io.BytesIO(res.content))
    text = "\n".join(p.text for p in doc.paragraphs)
    assert "Relatório de Execução do Objeto" in text
    assert "Metas — previsto × realizado" in text


def test_delivery_package_manifest_hashes_and_scope(client: TestClient, scenario):
    qs = f"from={scenario['from']}&to={scenario['to']}"
    res = client.get(f"/api/v1/accountability/package.zip?{qs}", headers=scenario["headers"])
    assert res.status_code == 200, res.text
    zf = zipfile.ZipFile(io.BytesIO(res.content))
    manifest_raw = zf.read("manifest.json")
    assert hashlib.sha256(manifest_raw).hexdigest() == res.headers["X-Manifest-SHA256"]
    manifest = json.loads(manifest_raw)
    assert manifest["pdfSigned"] is False
    paths = [f["path"] for f in manifest["files"]]
    for entry in manifest["files"]:
        assert hashlib.sha256(zf.read(entry["path"])).hexdigest() == entry["sha256"]
    assert sum(1 for p in paths if p.startswith("turmas/") and "lista_presenca" in p) >= 2
    assert any(p.endswith(".docx") for p in paths)
    assert {"LEIA-ME.txt", "manifest.sha256"} <= set(zf.namelist())

    teacher = client.get(f"/api/v1/accountability/package.zip?{qs}", headers=scenario["teacherHeaders"])
    teacher_paths = json.loads(zipfile.ZipFile(io.BytesIO(teacher.content)).read("manifest.json"))["files"]
    assert not any("Piano" in f["path"] for f in teacher_paths)

    too_long = client.get(
        f"/api/v1/accountability/package.zip?from=2024-01-01&to={scenario['to']}", headers=scenario["headers"]
    )
    assert too_long.status_code == 400


def test_public_transparency_is_anonymous_and_suppresses_small_cells(client: TestClient, scenario):
    res = client.get("/api/v1/public/transparency")
    assert res.status_code == 200, res.text
    data = res.json()["data"]
    assert data["uniqueBeneficiaries"] is None
    assert all(v is None or v == 0 or v >= 5 for v in data["territoryBuckets"].values())
    expected_held = sum(1 for d in scenario["days"] if d.year == date.today().year) + 1
    assert data["heldSessions"] == expected_held
    assert "Aluno O3" not in res.text
    pdf = client.get("/api/v1/public/transparency?format=pdf")
    assert pdf.content[:4] == b"%PDF"
    assert client.get(f"/api/v1/public/transparency?year={date.today().year + 1}").status_code == 400


def test_retention_and_anonymization(
    client: TestClient, db: Session, staff_coord, teacher_user, cpf_pool: Callable[[], str]
):
    headers = auth_header(client, staff_coord.email, "CoordTest1!")
    old_id = _student(client, headers, cpf_pool(), "Centro")
    active_id = _student(client, headers, cpf_pool(), "Centro")
    class_id = _class(client, headers, staff_coord.id, "Flauta")
    _enroll(client, headers, class_id, active_id)

    old = db.get(Student, uuid.UUID(old_id))
    long_ago = datetime(2012, 3, 1, tzinfo=timezone.utc)
    old.created_at = long_ago
    old.consent_signed_at = long_ago
    db.add(
        Enrollment(
            class_group_id=uuid.UUID(class_id),
            student_id=old.id,
            status=EnrollmentStatus.ENDED,
            enrolled_at=date(2012, 3, 1),
            ended_at=date(2013, 6, 30),
            end_reason=EnrollmentEndReason.COMPLETED,
        )
    )
    session = AttendanceSession(
        class_group_id=uuid.UUID(class_id),
        session_date=date(2013, 6, 1),
        status=SessionStatus.HELD,
        created_by_user_id=staff_coord.id,
    )
    db.add(session)
    db.flush()
    db.add(AttendanceRecord(session_id=session.id, student_id=old.id, status=AttendanceStatus.PRESENT))
    db.flush()

    report = client.get("/api/v1/accountability/retention", headers=headers).json()["data"]
    eligible = {r["studentId"]: r for r in report["eligible"]}
    assert old_id in eligible
    assert eligible[old_id]["retainUntil"] == "2023-06-30"
    assert active_id not in eligible

    teacher_headers = auth_header(client, teacher_user.email, "TeacherT1!")
    assert client.get("/api/v1/accountability/retention", headers=teacher_headers).status_code == 403
    assert (
        client.post(
            "/api/v1/accountability/retention/anonymize",
            headers=teacher_headers,
            json={"studentIds": [old_id], "dryRun": False},
        ).status_code
        == 403
    )

    blocked = client.post(
        "/api/v1/accountability/retention/anonymize",
        headers=headers,
        json={"studentIds": [old_id, active_id], "dryRun": False},
    )
    assert blocked.status_code == 400
    assert blocked.json()["error"]["studentIds"] == [active_id]

    dry = client.post(
        "/api/v1/accountability/retention/anonymize", headers=headers, json={"studentIds": [old_id]}
    )
    assert dry.json()["data"] == {"dryRun": True, "eligible": 1, "anonymized": 0}
    db.refresh(old)
    assert old.anonymized_at is None

    real = client.post(
        "/api/v1/accountability/retention/anonymize",
        headers=headers,
        json={"studentIds": [old_id], "dryRun": False},
    )
    assert real.status_code == 200, real.text
    db.refresh(old)
    assert old.anonymized_at is not None
    assert old.cpf.startswith("ANON-")
    assert old.full_name.startswith("Beneficiário anonimizado")
    assert old.birth_date == date(2000, 1, 1)
    assert old.address_street is None and old.cep is None
    assert old.address_neighborhood == "Centro"
    assert db.scalar(select(AttendanceRecord).where(AttendanceRecord.student_id == old.id)) is not None

    after = client.get("/api/v1/accountability/retention", headers=headers).json()["data"]
    assert old_id not in {r["studentId"] for r in after["eligible"]}
    assert after["totals"]["ANONYMIZED"] >= 1


def _write_test_p12(path, password: bytes) -> None:
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "Instituto Abda Teste")])
    now = datetime.now(timezone.utc)
    cert = (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - timedelta(days=1))
        .not_valid_after(now + timedelta(days=30))
        .sign(key, hashes.SHA256())
    )
    path.write_bytes(
        pkcs12.serialize_key_and_certificates(
            b"abda", key, cert, None, serialization.BestAvailableEncryption(password)
        )
    )


def test_pades_signing(client: TestClient, db: Session, scenario, tmp_path, monkeypatch):
    cg = db.get(ClassGroup, uuid.UUID(scenario["classA"]))
    qs = f"classGroupId={cg.id}&year={date.today().year}&month={date.today().month}&signed=true"

    monkeypatch.delenv("PDF_SIGNING_P12_PATH", raising=False)
    monkeypatch.delenv("PDF_SIGNING_P12_B64", raising=False)
    status = client.get("/api/v1/accountability/signing-status", headers=scenario["headers"]).json()["data"]
    assert status["configured"] is False
    unsigned = client.get(f"/api/v1/accountability/attendance-sheet.pdf?{qs}", headers=scenario["headers"])
    assert unsigned.status_code == 409
    assert unsigned.json()["error"]["code"] == "SIGNING_NOT_CONFIGURED"

    p12 = tmp_path / "abda.p12"
    _write_test_p12(p12, b"senha-teste")
    monkeypatch.setenv("PDF_SIGNING_P12_PATH", str(p12))
    monkeypatch.setenv("PDF_SIGNING_P12_PASSWORD", "senha-teste")
    status = client.get("/api/v1/accountability/signing-status", headers=scenario["headers"]).json()["data"]
    assert status["configured"] is True
    assert "Instituto Abda Teste" in status["subject"]

    res = client.get(f"/api/v1/accountability/attendance-sheet.pdf?{qs}", headers=scenario["headers"])
    assert res.status_code == 200, res.text
    assert hashlib.sha256(res.content).hexdigest() == res.headers["X-Document-SHA256"]
    sigs = PdfFileReader(io.BytesIO(res.content)).embedded_signatures
    assert len(sigs) == 1
    result = validate_pdf_signature(sigs[0])
    assert result.intact and result.valid
