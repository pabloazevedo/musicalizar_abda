"""Anti-IDOR e RBAC: professor B nunca alcança dados da turma/alunos do professor A."""

from __future__ import annotations

import uuid
from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.models import Teacher, User
from app.models.enums import Role
from tests.conftest import auth_header

pytestmark = pytest.mark.security

API = "/api/v1"
DENIED = {403, 404}


def _student(client: TestClient, headers: dict[str, str], cpf: str) -> str:
    name = f"Aluno Sec {cpf[-4:]}"
    res = client.post(
        f"{API}/students",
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
            "addressNeighborhood": "Centro",
            "addressCity": "Osasco",
            "addressUf": "SP",
            "cep": "06093000",
            "addressStreet": "Rua A",
            "addressNumber": "100",
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["data"]["id"]


def _class(client: TestClient, headers: dict[str, str], teacher_id: uuid.UUID) -> str:
    res = client.post(
        f"{API}/class-groups",
        headers=headers,
        json={"name": f"Sec {uuid.uuid4().hex[:6]}", "instrumentOrSubject": "Violino", "teacherId": str(teacher_id)},
    )
    assert res.status_code == 201, res.text
    return res.json()["data"]["id"]


def _enroll(client: TestClient, headers: dict[str, str], class_id: str, student_id: str) -> str:
    res = client.post(
        f"{API}/class-groups/{class_id}/enrollments",
        headers=headers,
        json={"studentId": student_id, "enrolledAt": (date.today() - timedelta(days=10)).isoformat()},
    )
    assert res.status_code == 201, res.text
    return res.json()["data"]["id"]


@pytest.fixture()
def other_teacher(db: Session, cpf_pool: Callable[[], str]) -> User:
    uid = uuid.uuid4()
    user = User(
        id=uid,
        email=f"teacher.b.{uid.hex[:8]}@test.abda",
        display_name="Prof B",
        password_hash=hash_password("TeacherB1!"),
        role=Role.TEACHER,
        is_active=True,
    )
    db.add(user)
    db.flush()
    db.add(Teacher(id=uid, cpf=cpf_pool(), phone_e164="+5511997000003"))
    db.flush()
    return user


@pytest.fixture()
def world(client: TestClient, staff_coord, teacher_user, other_teacher, cpf_pool: Callable[[], str]):
    coord = auth_header(client, staff_coord.email, "CoordTest1!")
    teacher_a = auth_header(client, teacher_user.email, "TeacherT1!")
    teacher_b = auth_header(client, other_teacher.email, "TeacherB1!")

    class_a = _class(client, coord, teacher_user.id)
    class_b = _class(client, coord, other_teacher.id)
    student_a = _student(client, coord, cpf_pool())
    student_b = _student(client, coord, cpf_pool())
    enrollment_a = _enroll(client, coord, class_a, student_a)
    _enroll(client, coord, class_b, student_b)

    doc = client.post(
        f"{API}/students/{student_a}/documents",
        headers=coord,
        data={"kind": "REGISTRATION_FORM"},
        files={"file": ("ficha.pdf", b"%PDF-1.4\n%sec\n", "application/pdf")},
    )
    assert doc.status_code == 201, doc.text

    session = client.post(
        f"{API}/class-groups/{class_a}/attendance-sessions",
        headers=teacher_a,
        json={
            "sessionDate": date.today().isoformat(),
            "status": "HELD",
            "content": "Escalas",
            "records": [{"studentId": student_a, "status": "PRESENT"}],
        },
    )
    assert session.status_code == 201, session.text

    assessment = client.post(
        f"{API}/assessments",
        headers=teacher_a,
        json={
            "studentId": student_a,
            "classGroupId": class_a,
            "assessedAt": date.today().isoformat(),
            "score": 8,
            "comment": "Boa evolução",
        },
    )
    assert assessment.status_code == 201, assessment.text

    notice = client.post(
        f"{API}/notices",
        headers=teacher_a,
        json={"title": "Aviso A", "body": "Ensaio", "segment": "CLASS_GROUP", "classGroupId": class_a},
    )
    assert notice.status_code == 201, notice.text

    return {
        "coord": coord,
        "teacherA": teacher_a,
        "teacherB": teacher_b,
        "teacherAId": str(teacher_user.id),
        "teacherBId": str(other_teacher.id),
        "classA": class_a,
        "classB": class_b,
        "studentA": student_a,
        "studentB": student_b,
        "enrollmentA": enrollment_a,
        "documentA": doc.json()["data"]["id"],
        "assessmentA": assessment.json()["data"]["id"],
        "noticeA": notice.json()["data"]["id"],
    }


def _assert_denied(res, label: str) -> None:
    assert res.status_code in DENIED, f"{label}: esperado 403/404, veio {res.status_code} {res.text[:200]}"


def test_teacher_cannot_read_or_change_other_teachers_students(client: TestClient, world):
    b, sa = world["teacherB"], world["studentA"]
    _assert_denied(client.get(f"{API}/students/{sa}", headers=b), "GET student")
    _assert_denied(client.patch(f"{API}/students/{sa}", headers=b, json={"fullName": "Hacked"}), "PATCH student")
    _assert_denied(client.get(f"{API}/students/{sa}/documents", headers=b), "GET documents")
    _assert_denied(
        client.get(f"{API}/students/{sa}/documents/{world['documentA']}/download", headers=b), "download document"
    )
    _assert_denied(
        client.post(
            f"{API}/students/{sa}/documents",
            headers=b,
            data={"kind": "SOCIAL_RECORD"},
            files={"file": ("x.pdf", b"%PDF-1.4\n", "application/pdf")},
        ),
        "upload document",
    )
    listed = client.get(f"{API}/students?pageSize=200", headers=b)
    assert listed.status_code == 200, listed.text
    ids = {s["id"] for s in listed.json()["data"]}
    assert sa not in ids
    assert world["studentB"] in ids


def test_document_of_other_student_not_reachable_via_own_student(client: TestClient, world):
    res = client.get(
        f"{API}/students/{world['studentB']}/documents/{world['documentA']}/download", headers=world["teacherB"]
    )
    _assert_denied(res, "download cruzado de documento")


def test_teacher_cannot_touch_other_teachers_class(client: TestClient, world):
    b, ca = world["teacherB"], world["classA"]
    _assert_denied(client.get(f"{API}/class-groups/{ca}", headers=b), "GET class")
    _assert_denied(client.patch(f"{API}/class-groups/{ca}", headers=b, json={"name": "Hacked"}), "PATCH class")
    _assert_denied(client.get(f"{API}/class-groups/{ca}/enrollments", headers=b), "GET enrollments")
    _assert_denied(
        client.post(
            f"{API}/class-groups/{ca}/enrollments",
            headers=b,
            json={"studentId": world["studentB"], "enrolledAt": date.today().isoformat()},
        ),
        "POST enrollment",
    )
    _assert_denied(
        client.patch(f"{API}/enrollments/{world['enrollmentA']}", headers=b, json={"status": "PAUSED"}),
        "PATCH enrollment",
    )
    _assert_denied(client.get(f"{API}/class-groups/{ca}/attendance-sessions", headers=b), "GET sessions")
    _assert_denied(
        client.post(
            f"{API}/class-groups/{ca}/attendance-sessions",
            headers=b,
            json={"sessionDate": date.today().isoformat(), "status": "HELD", "records": []},
        ),
        "POST session",
    )
    listed = client.get(f"{API}/class-groups", headers=b)
    assert listed.status_code == 200
    assert ca not in {c["id"] for c in listed.json()["data"]}


def test_teacher_cannot_reassign_own_class_or_enroll_foreign_student(client: TestClient, world):
    b = world["teacherB"]
    res = client.patch(f"{API}/class-groups/{world['classB']}", headers=b, json={"teacherId": world["teacherAId"]})
    assert res.status_code in {400, 403}, res.text
    res = client.post(
        f"{API}/class-groups/{world['classB']}/enrollments",
        headers=b,
        json={"studentId": world["studentA"], "enrolledAt": date.today().isoformat()},
    )
    assert res.status_code in DENIED, res.text


def test_teacher_cannot_read_or_write_other_teachers_assessments(client: TestClient, world):
    b = world["teacherB"]
    _assert_denied(client.get(f"{API}/assessments/{world['assessmentA']}", headers=b), "GET assessment")
    _assert_denied(
        client.patch(f"{API}/assessments/{world['assessmentA']}", headers=b, json={"comment": "x"}),
        "PATCH assessment",
    )
    for qs in (f"classGroupId={world['classA']}", f"studentId={world['studentA']}"):
        res = client.get(f"{API}/assessments?{qs}", headers=b)
        if res.status_code == 200:
            assert res.json()["data"] == [], f"lista vazou dados com {qs}"
        else:
            _assert_denied(res, f"GET assessments?{qs}")
    _assert_denied(
        client.post(
            f"{API}/assessments",
            headers=b,
            json={
                "studentId": world["studentA"],
                "classGroupId": world["classA"],
                "assessedAt": date.today().isoformat(),
                "comment": "x",
            },
        ),
        "POST assessment",
    )
    _assert_denied(
        client.post(
            f"{API}/assessments/batch",
            headers=b,
            json={
                "classGroupId": world["classA"],
                "assessedAt": date.today().isoformat(),
                "items": [{"studentId": world["studentA"], "comment": "x"}],
            },
        ),
        "POST batch",
    )
    res = client.post(
        f"{API}/assessments/batch",
        headers=b,
        json={
            "classGroupId": world["classB"],
            "assessedAt": date.today().isoformat(),
            "items": [{"studentId": world["studentA"], "comment": "x"}],
        },
    )
    assert res.status_code in {400, 403, 404}, f"batch na própria turma com aluno alheio: {res.status_code}"


def test_teacher_cannot_notify_other_class_or_read_its_jobs(client: TestClient, world):
    b = world["teacherB"]
    _assert_denied(
        client.post(
            f"{API}/notices",
            headers=b,
            json={"title": "x", "body": "x", "segment": "CLASS_GROUP", "classGroupId": world["classA"]},
        ),
        "POST notice",
    )
    _assert_denied(client.get(f"{API}/notices/{world['noticeA']}/jobs", headers=b), "GET notice jobs")


@pytest.mark.parametrize(
    "path",
    [
        "attendance.csv",
        "attendance-sheet.pdf",
        "class-diary.pdf",
        "indicators",
        "execution-report.docx",
        "package.zip",
    ],
)
def test_teacher_cannot_export_other_class(client: TestClient, world, path: str):
    today = date.today()
    qs = f"classGroupId={world['classA']}&from={(today - timedelta(days=30)).isoformat()}&to={today.isoformat()}"
    if path in {"attendance-sheet.pdf", "class-diary.pdf"}:
        qs += f"&year={today.year}&month={today.month}"
    res = client.get(f"{API}/accountability/{path}?{qs}", headers=world["teacherB"])
    _assert_denied(res, path)


def test_teacher_exports_without_filter_never_include_other_class(client: TestClient, world):
    today = date.today()
    qs = f"from={(today - timedelta(days=30)).isoformat()}&to={today.isoformat()}"
    res = client.get(f"{API}/accountability/attendance.csv?{qs}", headers=world["teacherB"])
    assert res.status_code == 200, res.text
    assert world["studentA"] not in res.text
    assert "Aluno Sec" not in res.text or world["studentB"] in res.text


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("get", "/users", None),
        ("post", "/users", {"email": "x@test.abda", "displayName": "X", "password": "Senha1234!", "role": "COORDINATOR"}),
        ("get", "/teachers", None),
        ("get", "/settings/whatsapp", None),
        ("put", "/settings/whatsapp", {"provider": "fake"}),
        ("delete", "/settings/whatsapp/token", None),
        ("post", "/settings/whatsapp/check", None),
        ("post", "/settings/whatsapp/test-message", {"phoneE164": "+5511987654321"}),
        ("post", "/notices", {"title": "x", "body": "x", "segment": "EXPLICIT_PHONES", "phones": ["+5511987654321"]}),
        ("post", "/calendar/breaks", {"name": "Pausa", "startDate": "2026-07-01", "endDate": "2026-07-02"}),
        ("get", "/accountability/retention", None),
        ("post", "/accountability/retention/anonymize", {"studentIds": [str(uuid.uuid4())], "dryRun": True}),
    ],
)
def test_teacher_blocked_from_staff_routes(client: TestClient, world, method: str, path: str, body):
    res = getattr(client, method)(f"{API}{path}", headers=world["teacherB"], **({"json": body} if body else {}))
    assert res.status_code == 403, f"{method.upper()} {path}: {res.status_code} {res.text[:200]}"


def test_teacher_cannot_escalate_own_role(client: TestClient, world):
    b, bid = world["teacherB"], world["teacherBId"]
    res = client.patch(f"{API}/teachers/{bid}", headers=b, json={"role": "COORDINATOR"})
    assert res.status_code == 403, res.text
    res = client.patch(f"{API}/users/{bid}", headers=b, json={"role": "SYSTEM_ANALYST"})
    assert res.status_code == 403, res.text


def test_coordinator_cannot_grant_system_analyst(client: TestClient, world, staff_coord, cpf_pool):
    coord = world["coord"]
    res = client.patch(f"{API}/teachers/{staff_coord.id}", headers=coord, json={"role": "SYSTEM_ANALYST"})
    assert res.status_code == 403, f"coordenação se promoveu a analista: {res.status_code}"
    res = client.patch(f"{API}/teachers/{world['teacherBId']}", headers=coord, json={"role": "SYSTEM_ANALYST"})
    assert res.status_code == 403, res.text
    res = client.post(
        f"{API}/teachers",
        headers=coord,
        json={
            "email": f"novo.{uuid.uuid4().hex[:6]}@test.abda",
            "displayName": "Novo Analista",
            "password": "Senha12345!",
            "cpf": cpf_pool(),
            "phoneE164": "+5511987654321",
            "role": "SYSTEM_ANALYST",
        },
    )
    assert res.status_code == 403, res.text


def test_coordinator_cannot_reset_system_analyst_password(client: TestClient, db: Session, world, cpf_pool):
    uid = uuid.uuid4()
    db.add(
        User(
            id=uid,
            email=f"analyst.{uid.hex[:8]}@test.abda",
            display_name="Analista",
            password_hash=hash_password("AnalystT1!"),
            role=Role.SYSTEM_ANALYST,
            is_active=True,
        )
    )
    db.flush()
    db.add(Teacher(id=uid, cpf=cpf_pool(), phone_e164="+5511997000004"))
    db.flush()
    res = client.patch(f"{API}/teachers/{uid}", headers=world["coord"], json={"password": "Tomada1234!"})
    assert res.status_code == 403, res.text


def test_unauthenticated_requests_rejected(client: TestClient, world):
    for path in (
        f"/students/{world['studentA']}",
        "/students",
        "/class-groups",
        f"/assessments/{world['assessmentA']}",
        "/accountability/indicators",
        "/users",
        "/settings/whatsapp",
        "/notices/channel",
    ):
        assert client.get(f"{API}{path}").status_code == 401, path


@pytest.mark.parametrize("variant", ["wrong-secret", "alg-none", "expired", "unknown-user"])
def test_forged_tokens_rejected(client: TestClient, world, staff_coord, variant: str):
    now = datetime.now(UTC)
    claims = {
        "sub": str(staff_coord.id),
        "email": staff_coord.email,
        "role": "SYSTEM_ANALYST",
        "isTeacher": True,
        "exp": now + timedelta(minutes=5),
    }
    if variant == "wrong-secret":
        token = jwt.encode(claims, "not-the-real-secret-0123456789abcdef", algorithm="HS256")
    elif variant == "alg-none":
        token = jwt.encode(claims, None, algorithm="none")
    elif variant == "expired":
        token = jwt.encode({**claims, "exp": now - timedelta(minutes=1)}, get_settings().jwt_access_secret, "HS256")
    else:
        token = jwt.encode({**claims, "sub": str(uuid.uuid4())}, get_settings().jwt_access_secret, "HS256")
    res = client.get(f"{API}/students", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 401, f"{variant}: {res.status_code}"


def test_role_claim_in_token_is_not_trusted(client: TestClient, world, other_teacher):
    token = jwt.encode(
        {
            "sub": str(other_teacher.id),
            "email": other_teacher.email,
            "role": "SYSTEM_ANALYST",
            "isTeacher": True,
            "exp": datetime.now(UTC) + timedelta(minutes=5),
        },
        get_settings().jwt_access_secret,
        algorithm="HS256",
    )
    res = client.get(f"{API}/users", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 403


def test_deactivated_user_token_stops_working(client: TestClient, db: Session, world, other_teacher):
    other_teacher.is_active = False
    db.flush()
    res = client.get(f"{API}/students", headers=world["teacherB"])
    assert res.status_code == 401
