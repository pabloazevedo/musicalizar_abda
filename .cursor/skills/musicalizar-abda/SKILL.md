---
name: musicalizar-abda
description: >-
  Domínio e workflows do Musicalizar-Abda (ONG Instituto Abda): React/AntD +
  FastAPI, turmas (matrícula/chamada/avaliação), alunos LGPD, prestação de contas,
  calendário Osasco e deploy AWS baixo custo. Use ao editar este repositório.
---

# Musicalizar - Abda

## Quando usar

Trabalhando neste monorepo de gestão de escola de música da ONG (cadastro, turmas, frequência, avaliações, avisos WhatsApp, prestação de contas).

## Stack

| Camada | Tech |
|--------|------|
| Web | `apps/web` — React + Vite + Ant Design (nginx) |
| API | `services/api` — FastAPI + SQLAlchemy |
| Worker | mesmo image — `python -m app.worker` (WhatsApp jobs) |
| DB | Postgres 16 (Compose) |
| Runtime | `docker/docker-compose.yml` (local) · `docker-compose.aws.yml` (EC2) |

Identidade visual: tema `ABDA` (`#354463`, `#FAC033`, `#0B8A41`), fontes Quicksand / Merriweather / Caveat.

## Comandos

```bash
docker compose -f docker/docker-compose.yml up --build
./scripts/test-all.sh                    # foundation + unit + integration
docker compose -f docker/docker-compose.yml exec api pytest -q
# Web: http://localhost:8080  API: http://localhost:3000/api/v1
```

Seed local: ver tabela de contas no `README.md` (não versionar senhas neste skill).

## Domínio (UI)

- **Turmas** (`ClassesPage`): abas Matrículas · Chamada · Avaliação
  - `EnrollmentsPanel` — filtros status, densidade, agrupamento, transferência
  - `AttendancePanel` — vigência na data, status de sessão, calendário Osasco
  - `AssessmentPanel` — individual / lote / histórico, PATCH, export CSV
- **Alunos** (`StudentsPage` + `StudentCreatePage`)
  - Lista: busca, filtros, turmas ativas, export sem CPF; deep-link `?q=&auth=`
  - Ficha: revelar dados sensíveis (CPF/RG/telefones/endereço) só sob demanda
- **Professores** (`TeachersPage` + `pages/teachers/TeacherFormPage`): cadastro e edição em página própria (`/professores/novo`, `/professores/:id/editar`); `GET /teachers` sem PII, detalhe só ao revelar
- **Configurações** (`pages/settings/SettingsPage`, staff): conexão WhatsApp Cloud API em `whatsapp_settings`; token criptografado e nunca retornado. Testes que disparam avisos exigem modo `fake`
- **Prestação** — diários / público atendido (PDF/CSV)
- **Calendário** — feriados BR/SP/Osasco + pausas `SERVICE_PAUSE` por turma

## API (notas recentes)

- `GET /students` — `for_list=True`: omite CPF/PII; inclui `currentClasses`, `hasActiveEnrollment`
- `GET /assessments?classGroupId=` · `POST /assessments/batch` · `PATCH /assessments/:id`
- Isolamento professor: turmas/alunos/avaliações no escopo do `teacher_id` (coord/analista global)

## Privacidade

Não exibir CPF na lista. Em edição, mascarar/ocultar PII até “Revelar dados sensíveis”. Export CSV de alunos sem documentos/contatos.

## AWS (baixo custo)

EC2 (`t4g.small`) + EIP + Compose + Postgres no host + S3 uploads. Sem ALB/NAT/RDS/CloudFront/WAF. Disco 20 GB com `DeleteOnTermination`; `aws-deploy.sh delete` também remove disco e IP órfãos do projeto.

```bash
./scripts/aws-deploy.sh create|bootstrap|status
# docs: docs/architecture/10-aws-deploy.md · ADR-005
```

## Docs canônicas

Ver `reference.md` neste skill. Priorizar `docs/architecture/` e ADRs antes de inventar contratos.
