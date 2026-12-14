# 5. Matriz de Responsabilidades e Fase 1 — Musicalizar - Abda

## Fronteiras (não cruzar sem Orquestrador)

| Agente | Pode alterar | Não pode alterar sozinho |
|--------|--------------|--------------------------|
| **Arquitetura / Orquestrador** | ADRs, docs de referência, estrutura de monorepo, RBAC | implementação detalhada de feature sem handoff |
| **Banco de Dados** | SQLAlchemy models, Alembic, índices, seeds de teste | endpoints, UI, regras WhatsApp |
| **Backend / Mensageria** | FastAPI routers, worker, gateway WhatsApp, logs/retry | schema sem sync da spec; UI |
| **Frontend / UI** | React + Ant Design, navegação, formulários, estados | contratos API; schema; políticas RBAC |
| **Segurança / QA** | testes U/I/S, fixtures anti-IDOR, scan de segredos, hardening checklist | mudar regra de negócio sem abrir issue na spec |

Contratos compartilhados (`openapi.yaml`, `schema.prisma`, matriz RBAC) = **especificação de referência** + aprovação do Orquestrador.

---

## Fase 1 — o que cada agente executa

Objetivo: esqueleto executável + contratos + testes em containers verdes. **Ainda sem** produto completo.

### 1. Orquestrador
- [x] Prompt 0 / docs de fundação (este pacote)
- [x] Validar ADRs e estrutura de pastas `apps/` + `services/` + `docker/`
- [x] Gate Fase 1 → Fase 2 (checklist abaixo) — verde em `./scripts/test-all.sh`

### 2. Agente de Banco de Dados
- [x] `services/api/prisma/schema.prisma` conforme [02-modelo-dados-isolamento.md](./02-modelo-dados-isolamento.md)
- [x] Migration inicial versionada + seed anti-IDOR (`teacher_a/b`, `coordinator`)
- [x] `db` no compose + migrate no entrypoint de teste

### 3. Agente de Backend e Mensageria
- [x] Scaffold NestJS: Auth, Students, ClassGroups, Enrollments, Attendance, Assessments, Notices
- [x] JWT + guards RBAC + filtros de ownership
- [x] `WhatsAppGateway` fake + worker lendo `message_jobs`
- [x] `openapi.yaml` alinhado a [03-contratos-e-fluxos.md](./03-contratos-e-fluxos.md)
- [x] `.env.example` sem segredos reais

### 4. Agente de Frontend / UI
- [x] Scaffold Flutter M3 (targets: windows, macos, android, ios)
- [x] Telas mínimas: login, lista de turmas, placeholder alunos
- [x] Cliente HTTP (`ApiClient`) alinhado aos contratos
- [x] Tema M3 + pt-BR

### 5. Agente de Segurança e QA
- [x] Suites `api-unit`, `api-integration`, `api-security` no compose.test
- [x] Casos anti-IDOR da matriz em [04-seguranca-e-testes.md](./04-seguranca-e-testes.md)
- [x] Script `scripts/test-all.sh` como único entrypoint local/CI
- [x] `.gitignore` atualizado; sem segredos no tree

---

## Gate de validação (antes da Fase 2)

Tudo deve passar **em containers** via `./scripts/test-all.sh`:

1. Postgres de teste sobe; migrate + seed OK  
2. Testes unitários API OK  
3. Testes de integração dos fluxos: login, matrícula, frequência, avaliação, notice→jobs OK  
4. Suite de segurança anti-IDOR + auth + validation OK  
5. OpenAPI e Prisma coerentes com a spec (review Orquestrador)  
6. App Flutter compila pelo menos para um target + `flutter test` básico (container Linux)  
7. Nenhum segredo real commitado; `.env.example` presente  

**Fase 2 (próximo prompt, fora deste entregável):** completar UI dos fluxos do dia a dia, provider WhatsApp real (adapter), hardening RLS opcional, rate limit em deploy, builds desktop/mobile de release.

---

## Ordem sugerida de handoff na Fase 1

```
Orquestrador (estrutura)
    → DB (schema + seed)
        → Backend (API + worker + OpenAPI)
            → Segurança/QA (testes containers) ⟷ Backend (correções)
            → Frontend (scaffold M3 + login/turmas)
                → Orquestrador (gate Fase 1)
```
