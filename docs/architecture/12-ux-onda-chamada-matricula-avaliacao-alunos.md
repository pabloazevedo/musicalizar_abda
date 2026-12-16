# 12. UX entregue — Chamada, Matrículas, Avaliação, Alunos

Resumo da onda de UI em `apps/web` (React + Ant Design), alinhada aos contratos em [`03-contratos-e-fluxos.md`](03-contratos-e-fluxos.md).

**Entrada:** `ClassesPage` — abas por turma: **Matrículas**, **Chamada**, **Avaliação**.  
**Alunos:** lista global + ficha de criação/edição.

---

## Matrículas (`EnrollmentsPanel`)

- Lista matrículas da turma; matricular aluno existente; pausar / reativar / encerrar.
- Encerramento com motivo (`endReason` / notas) quando aplicável.
- Bloqueio se o aluno ainda não tem **autorização de estudo / LGPD** completa (`studyAuthorized`) — alerta + link para a ficha.
- Contador de ACTIVE na aba da turma.

---

## Chamada (`AttendancePanel`)

- Seleção de data; carrega sessão existente do dia (upsert).
- Status da sessão: `HELD`, `CANCELLED`, `HOLIDAY`, `MAKEUP` (com hints).
- Por aluno matriculado na data: P / F / A / J (`PRESENT`, `ABSENT`, `LATE`, `EXCUSED`) + notas opcionais.
- Campos de conteúdo, duração e motivo de cancelamento/pausa.
- Feedback pós-salvar; atalho para prestação de contas (folha/CSV mensal em Prestação de Contas).

---

## Avaliação (`AssessmentPanel`)

- Lista avaliações da turma (`GET /assessments?classGroupId=`).
- Lançamento individual e em lote (`POST /assessments/batch`) com rubricas (Ritmo, Postura, …).
- Edição via `PATCH /assessments/:id` (nota, comentário, `clearScore`).
- Export CSV local da grade; só alunos matriculados na data da avaliação.

---

## Alunos (`StudentsPage` + ficha)

### Lista

- API com `for_list`: **sem** CPF, RG, e-mail, telefones, endereço, documentos nem notas (LGPD / shoulder surfing).
- Campos úteis: nome, idade, curso/oficina, `studyAuthorized`, chips de `currentClasses`, `hasActiveEnrollment`, WhatsApp opt-in.
- Filtros: busca por nome; autorização apta/pendente; com/sem matrícula ativa; curso; só WhatsApp; ordenação (nome / pendentes / mais novos).
- Contadores (total, pendentes LGPD, sem turma).
- Export CSV **sem** PII sensível (nome, idade, curso, autorização, turmas, opt-in).
- Atalho para chamada da primeira turma ativa.

### Ficha (criar/editar)

- Cadastro completo + consentimentos LGPD e autorização de estudo.
- Em edição: CPF/RG/telefones/endereço **ocultos até revelar** (mesmo princípio LGPD).
- Upload de documentos assinados (`REGISTRATION_FORM`, `SOCIAL_RECORD`) → storage local ou S3.

---

## Mapa rápido UI ↔ API

| UX | Principais endpoints |
|----|----------------------|
| Matrículas | `GET/POST …/enrollments`, `PATCH /enrollments/:id` |
| Chamada | `GET/POST …/attendance-sessions` |
| Avaliação | `GET /assessments?classGroupId=`, `POST /assessments`, `POST /assessments/batch`, `PATCH /assessments/:id` |
| Lista alunos | `GET /students` (`for_list`) |
| Ficha | `GET/PATCH /students/:id`, upload documentos |

---

## Status Fase 2

Histórico geral: [`08-fase2-status.md`](08-fase2-status.md). Esta onda é a UX atual pós-migração React/FastAPI.
