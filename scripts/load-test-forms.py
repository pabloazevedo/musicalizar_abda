#!/usr/bin/env python3
"""Carga nos formulários + persistência (API) — Musicalizar / Instituto Abda.

Simula preenchimento e gravação dos fluxos de formulário da UI via HTTP,
com usuários concorrentes. Não é browser E2E: valida a camada que persiste.

Uso:
  BASE_URL=http://localhost:3000 \\
  LOAD_USERS=8 LOAD_LOOPS=3 \\
  python scripts/load-test-forms.py

Variáveis:
  BASE_URL      default http://api:3000 (no compose) ou http://localhost:3000
  EMAIL/PASSWORD  credenciais staff (seed)
  LOAD_USERS    workers concorrentes (default 6)
  LOAD_LOOPS    ciclos por worker (default 2)
"""

from __future__ import annotations

import os
import statistics
import sys
import time
import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Any

import httpx

BASE = os.environ.get("BASE_URL", "http://localhost:3000").rstrip("/")
API = f"{BASE}/api/v1"
EMAIL = os.environ.get("EMAIL", "coord@musicalizar.abda")
PASSWORD = os.environ.get("PASSWORD", "Coord123!")
USERS = int(os.environ.get("LOAD_USERS", "6"))
LOOPS = int(os.environ.get("LOAD_LOOPS", "2"))
TIMEOUT = float(os.environ.get("LOAD_TIMEOUT", "30"))


def _cpf_digits(base9: str) -> str:
    def digit(nums: str) -> str:
        total = sum(int(n) * w for n, w in zip(nums, range(len(nums) + 1, 1, -1)))
        rem = total % 11
        return "0" if rem < 2 else str(11 - rem)

    d1 = digit(base9)
    d2 = digit(base9 + d1)
    return base9 + d1 + d2


def unique_cpf(seed: str) -> str:
    n = int(uuid.uuid5(uuid.NAMESPACE_OID, seed).int % 1_000_000_000)
    base = f"{n:09d}"
    if base == base[0] * 9:
        base = f"{(n + 1) % 1_000_000_000:09d}"
    return _cpf_digits(base)


@dataclass
class Sample:
    name: str
    ok: bool
    ms: float
    detail: str = ""


@dataclass
class WorkerResult:
    worker: int
    samples: list[Sample] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)


class Api:
    def __init__(self, token: str | None = None) -> None:
        self.client = httpx.Client(timeout=TIMEOUT)
        self.token = token

    def close(self) -> None:
        self.client.close()

    def _headers(self) -> dict[str, str]:
        h = {"Content-Type": "application/json"}
        if self.token:
            h["Authorization"] = f"Bearer {self.token}"
        return h

    def call(
        self, method: str, path: str, *, json: dict | None = None, name: str
    ) -> tuple[Sample, Any]:
        url = f"{API}{path}"
        t0 = time.perf_counter()
        try:
            res = self.client.request(method, url, headers=self._headers(), json=json)
            ms = (time.perf_counter() - t0) * 1000
            if res.status_code >= 400:
                sample = Sample(name, False, ms, f"HTTP {res.status_code}: {res.text[:180]}")
                return sample, None
            body: Any = None
            ctype = res.headers.get("content-type", "")
            if res.content and "application/json" in ctype:
                body = res.json()
            elif res.content:
                body = {"bytes": len(res.content)}
            return Sample(name, True, ms), body
        except Exception as exc:  # noqa: BLE001
            ms = (time.perf_counter() - t0) * 1000
            return Sample(name, False, ms, str(exc)), None


def login() -> str:
    with httpx.Client(timeout=TIMEOUT) as client:
        res = client.post(
            f"{API}/auth/login",
            json={"email": EMAIL, "password": PASSWORD},
        )
        res.raise_for_status()
        return res.json()["data"]["accessToken"]


def adult_student(cpf: str, tag: str) -> dict:
    return {
        "fullName": f"Carga Aluno {tag}",
        "cpf": cpf,
        "rg": "11.111.111-1",
        "phoneE164": "+5511976543210",
        "birthDate": "2000-01-01",
        "email": f"carga.{tag}@test.abda",
        "courseOrWorkshop": "Teclado",
        "schoolShift": "EVENING",
        "schedulePreference": "Segunda 19h",
        "classLocation": "Sede Instituto Abda",
        "addressStreet": "Rua Cacilda Becker",
        "addressNumber": "89",
        "cep": "06144180",
        "addressNeighborhood": "Veloso",
        "addressCity": "Osasco",
        "addressUf": "SP",
        "lgpdConsent": True,
        "enrollmentConsent": True,
        "consentSignerRole": "SELF",
        "consentSignedPlace": "Osasco - SP",
        "signerFullName": f"Carga Aluno {tag}",
        "instituteRepresentativeName": "Coord Abda",
        "whatsappOptIn": True,
    }


def run_worker(worker: int, loops: int) -> WorkerResult:
    result = WorkerResult(worker=worker)
    token = login()
    api = Api(token)
    try:
        for loop in range(loops):
            tag = f"w{worker}l{loop}-{uuid.uuid4().hex[:8]}"
            cpf = unique_cpf(tag)

            # 1) Health
            t0 = time.perf_counter()
            try:
                hr = api.client.get(f"{BASE}/health")
                ms = (time.perf_counter() - t0) * 1000
                result.samples.append(Sample("health", hr.status_code == 200, ms, hr.text[:80]))
            except Exception as exc:  # noqa: BLE001
                result.samples.append(Sample("health", False, 0, str(exc)))

            # 2) Formulário aluno (create)
            s, body = api.call(
                "POST",
                "/students",
                json=adult_student(cpf, tag),
                name="form.student.create",
            )
            result.samples.append(s)
            if not s.ok or not body:
                result.errors.append(s.detail)
                continue
            student_id = body["data"]["id"]

            # 3) Formulário aluno (edit/persist)
            s, _ = api.call(
                "PATCH",
                f"/students/{student_id}",
                json={
                    "fullName": f"Carga Aluno {tag} Editado",
                    "courseOrWorkshop": "Violão",
                    "schedulePreference": "Quarta 18h",
                },
                name="form.student.update",
            )
            result.samples.append(s)
            if not s.ok:
                result.errors.append(s.detail)

            # 4) Formulário turma
            s, body = api.call(
                "POST",
                "/class-groups",
                json={
                    "name": f"Turma Carga {tag}",
                    "instrumentOrSubject": "Violino",
                    "durationMinutes": 60,
                    "startsAtLocal": "10:00",
                },
                name="form.class_group.create",
            )
            result.samples.append(s)
            if not s.ok or not body:
                result.errors.append(s.detail)
                continue
            class_id = body["data"]["id"]

            # 5) Matrícula
            s, body = api.call(
                "POST",
                f"/class-groups/{class_id}/enrollments",
                json={
                    "studentId": student_id,
                    "enrolledAt": (date.today() - timedelta(days=7)).isoformat(),
                },
                name="form.enrollment.create",
            )
            result.samples.append(s)
            if not s.ok:
                result.errors.append(s.detail)

            # 6) Chamada / presença
            s, _ = api.call(
                "POST",
                f"/class-groups/{class_id}/attendance-sessions",
                json={
                    "sessionDate": date.today().isoformat(),
                    "status": "HELD",
                    "durationMinutes": 60,
                    "content": f"Aula carga {tag}",
                    "records": [{"studentId": student_id, "status": "PRESENT"}],
                },
                name="form.attendance.create",
            )
            result.samples.append(s)
            if not s.ok:
                result.errors.append(s.detail)

            # 7) Avaliação
            s, _ = api.call(
                "POST",
                "/assessments",
                json={
                    "studentId": student_id,
                    "classGroupId": class_id,
                    "assessedAt": date.today().isoformat(),
                    "score": 8.5,
                    "rubricLabel": "Técnica",
                    "comment": f"Avaliação carga {tag}",
                },
                name="form.assessment.create",
            )
            result.samples.append(s)
            if not s.ok:
                result.errors.append(s.detail)

            # 8) Aviso WhatsApp
            s, _ = api.call(
                "POST",
                "/notices",
                json={
                    "title": f"Aviso carga {tag}",
                    "body": "Mensagem de teste de carga — não enviar a responsáveis reais.",
                    "segment": "CLASS_GROUP",
                    "classGroupId": class_id,
                },
                name="form.notice.create",
            )
            result.samples.append(s)
            if not s.ok:
                result.errors.append(s.detail)

            # 9) Pausa de serviço (~15 dias)
            start = date.today() + timedelta(days=30 + worker)
            end = start + timedelta(days=14)
            s, body = api.call(
                "POST",
                "/calendar/breaks",
                json={
                    "kind": "SERVICE_PAUSE",
                    "name": f"Pausa carga {tag}",
                    "classGroupId": class_id,
                    "startDate": start.isoformat(),
                    "endDate": end.isoformat(),
                    "notes": "Gerado por load-test-forms",
                },
                name="form.service_pause.create",
            )
            result.samples.append(s)
            if not s.ok:
                result.errors.append(s.detail)
            pause_id = body["data"]["id"] if s.ok and body else None

            # 10) Persistência: listagens (confirmam leitura após escrita)
            for path, name in (
                ("/students", "persist.students.list"),
                ("/class-groups", "persist.class_groups.list"),
                (f"/class-groups/{class_id}/enrollments", "persist.enrollments.list"),
                (f"/class-groups/{class_id}/attendance-sessions", "persist.attendance.list"),
                ("/calendar/breaks", "persist.calendar_breaks.list"),
            ):
                s, _ = api.call("GET", path, name=name)
                result.samples.append(s)
                if not s.ok:
                    result.errors.append(s.detail)

            # 11) Relatórios (formulários de export — leitura/geração)
            ym = date.today()
            s, _ = api.call(
                "GET",
                f"/accountability/attendance-sheet.pdf?classGroupId={class_id}&year={ym.year}&month={ym.month}",
                name="form.report.attendance_sheet",
            )
            result.samples.append(s)
            if not s.ok:
                result.errors.append(s.detail)

            if pause_id:
                s, _ = api.call(
                    "DELETE",
                    f"/calendar/breaks/{pause_id}",
                    name="form.service_pause.delete",
                )
                result.samples.append(s)
                if not s.ok:
                    result.errors.append(s.detail)
    finally:
        api.close()
    return result


def summarize(results: list[WorkerResult]) -> int:
    samples = [s for r in results for s in r.samples]
    by_name: dict[str, list[Sample]] = {}
    for s in samples:
        by_name.setdefault(s.name, []).append(s)

    print()
    print(f"BASE={BASE} USERS={USERS} LOOPS={LOOPS}")
    print(f"total_requests={len(samples)}")
    print()
    print(f"{'scenario':<32} {'n':>4} {'ok%':>7} {'p50ms':>8} {'p95ms':>8} {'maxms':>8}")
    print("-" * 72)
    failed = 0
    for name in sorted(by_name):
        xs = by_name[name]
        ok = sum(1 for s in xs if s.ok)
        failed += len(xs) - ok
        times = sorted(s.ms for s in xs)
        p50 = statistics.median(times)
        p95 = times[max(0, int(len(times) * 0.95) - 1)]
        print(
            f"{name:<32} {len(xs):>4} {100 * ok / len(xs):>6.1f}% "
            f"{p50:>8.1f} {p95:>8.1f} {max(times):>8.1f}"
        )

    err_lines = [e for r in results for e in r.errors][:12]
    if err_lines:
        print()
        print("sample_errors:")
        for e in err_lines:
            print(f"  - {e}")

    print()
    if failed:
        print(f"RESULT=FAIL failed_requests={failed}")
        return 1
    print("RESULT=PASS")
    return 0


def main() -> int:
    # sanity login
    try:
        token = login()
    except Exception as exc:  # noqa: BLE001
        print(f"login failed: {exc}", file=sys.stderr)
        return 2

    channel = httpx.get(f"{API}/notices/channel", headers={"Authorization": f"Bearer {token}"}, timeout=TIMEOUT)
    channel.raise_for_status()
    if channel.json()["data"]["mode"] != "fake":
        print("abortado: o WhatsApp está em envio real; volte para o modo simulação", file=sys.stderr)
        return 2

    t0 = time.perf_counter()
    results: list[WorkerResult] = []
    with ThreadPoolExecutor(max_workers=USERS) as pool:
        futs = [pool.submit(run_worker, i, LOOPS) for i in range(USERS)]
        for fut in as_completed(futs):
            results.append(fut.result())
    elapsed = time.perf_counter() - t0
    print(f"wall_seconds={elapsed:.2f}")
    return summarize(results)


if __name__ == "__main__":
    raise SystemExit(main())
