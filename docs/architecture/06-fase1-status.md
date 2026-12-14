# Fase 1 — Status — Musicalizar - Abda

**Status:** GATE FASE 1 VERDE  
**Validação:** `./scripts/test-all.sh` — foundation + api-unit + api-integration + api-security + flutter-test (containers)

## Entregue

- Monorepo: `apps/mobile` (Flutter M3) + `services/api` (NestJS + Prisma)
- Schema, migration e seed anti-IDOR
- Auth JWT, RBAC, ownership por professor
- Fluxos: alunos, turmas, matrícula, frequência, avaliações, notices + jobs
- Worker WhatsApp com gateway fake
- OpenAPI inicial
- Suites unit / integration / security + flutter test em containers

## Credenciais de seed (somente teste)

| Usuário | Senha |
|---------|-------|
| coord@musicalizar.abda | Coord123! |
| teacher.a@musicalizar.abda | TeacherA123! |
| teacher.b@musicalizar.abda | TeacherB123! |
