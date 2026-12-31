# 3. Contratos Iniciais e Fluxos Críticos — Musicalizar - Abda

Base URL: `/api/v1`  
Auth: `Authorization: Bearer <access_token>`  
Implementação: FastAPI (Python) + React/Ant Design.

## Papéis (RBAC resumido)

**Papel (`role`) e perfil docente (`Teacher`) são ortogonais.** Qualquer papel pode ter ou não perfil de professor; quem tem perfil pode ser dono de turma. Login devolve `isTeacher` além de `role`.

| Recurso | TEACHER (Professor) | COORDINATOR (Coordenador) | SYSTEM_ANALYST (Analista de Sistemas) |
|---------|---------------------|---------------------------|----------------------------------------|
| Turmas/alunos/chamada/avaliações | CRUD no próprio escopo (se `isTeacher`) | CRUD global; pode ser dono se `isTeacher` | CRUD global; pode ser dono se `isTeacher` |
| Professores (`/teachers`) | — | CRUD + `POST /teachers/attach` | CRUD + attach |
| Usuários staff (`/users`) | — | — | CRUD (`alsoTeacher` opcional) |
| Avisos WhatsApp | criar no próprio segmento | qualquer segmento autorizado | qualquer segmento autorizado |
| Audit logs | — | leitura | leitura / administração |

Códigos de erro estáveis: `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_ERROR`, `CONFLICT`, `RATE_LIMITED`.

---

## Auth

### `POST /auth/login`
```json
{ "email": "prof@abda.org", "password": "..." }
```
```json
{
  "data": {
    "accessToken": "...",
    "expiresIn": 900,
    "user": {
      "id": "...",
      "email": "...",
      "role": "TEACHER",
      "roleLabel": "Professor",
      "displayName": "Ana",
      "isTeacher": true
    }
  }
}
```

### `POST /auth/refresh` · `POST /auth/logout`

---

## Professores (coordenação)

### `POST /teachers`
```json
{
  "email": "prof@abda.org",
  "displayName": "Ana Silva",
  "password": "SenhaForte1",
  "cpf": "39053344705",
  "phoneE164": "+5511999999999",
  "role": "TEACHER"
}
```
`role` opcional (`TEACHER` | `COORDINATOR` | `SYSTEM_ANALYST`): cria usuário com esse papel **e** perfil docente. Staff sem perfil usa `alsoTeacher` em `/users` ou:

### `POST /teachers/attach`
```json
{ "userId": "...", "cpf": "...", "phoneE164": "+5511..." }
```

### `GET /teachers` · `GET /teachers/:id` · `PATCH /teachers/:id`
Lista quem tem perfil `Teacher` (qualquer papel). A lista omite CPF, celular e endereço; esses dados vêm só em `GET /teachers/:id`.

Patch pode alterar `displayName`, `cpf`, `phoneE164`, endereço, `isActive`, `password` e `role`. O e-mail é imutável.

- Endereço: enviado completo; `{"cep": null}` apaga o endereço; omitido, fica como está.
- `transferClassesTo` (só com `isActive: false`): passa as turmas ativas para outro professor ativo, na mesma transação.
- `403` ao desativar a própria conta, ou quando a coordenação concede o papel de analista ou altera uma conta de analista.
- Auditoria `teacher.update`: `changedFields` (só nomes), antes/depois de `role` e `isActive`, e `classesTransferred`.

---

## Alunos

### `POST /students` — cadastro
```json
{
  "fullName": "João Silva",
  "birthDate": "2012-05-10",
  "phoneE164": "+5511987654321",
  "guardianName": "Maria Silva",
  "guardianPhoneE164": "+5511912345678",
  "whatsappOptIn": true,
  "notes": null
}
```
Teacher: aluno só fica visível após matrícula em turma própria (ou matrícula imediata no mesmo fluxo UI).  
Coordinator: visível globalmente.

### `GET /students` · `GET /students/:id` · `PATCH /students/:id`
Listagem do teacher = alunos que criou **ou** com enrollment ACTIVE em turmas dele.

**Lista (`GET /students`)** e nested `student` em **matrículas** usam `for_list=True` (LGPD):
- Inclui `currentClasses[]` / `hasActiveEnrollment`; mantém `fullName`, `age`, `studyAuthorized`, `whatsappOptIn`, curso
- **Omite** CPF, RG, e-mail, telefones, endereço, responsável, consentimentos brutos, documentos e notas
- Detalhe `GET /students/:id` mantém campos completos (UI revela sob demanda na ficha)

---

## Turmas e matrícula

### `POST /class-groups`
```json
{
  "name": "Violão Iniciante A",
  "instrumentOrSubject": "Violão",
  "weekday": 2,
  "startsAtLocal": "18:00"
}
```
Teacher: `teacherId` = self. Coordinator pode informar `teacherId`.

### `POST /class-groups/:id/enrollments` — matrícula
```json
{ "studentId": "...", "enrolledAt": "2026-03-01" }
```
Regras: turma deve pertencer ao professor (ou coord); aluno existe; sem enrollment ACTIVE duplicado.

### `PATCH /enrollments/:id` — `{ "status": "ENDED", "endedAt": "..." }`

---

## Frequência

### `POST /class-groups/:id/attendance-sessions`
```json
{
  "sessionDate": "2026-03-04",
  "records": [
    { "studentId": "...", "status": "PRESENT" },
    { "studentId": "...", "status": "ABSENT" }
  ],
  "notes": null
}
```
Fluxo: validar ownership da turma → alunos devem estar matriculados ACTIVE → upsert sessão do dia → gravar records → audit.

### `GET /class-groups/:id/attendance-sessions?from=&to=`

---

## Avaliações

### `POST /assessments`
```json
{
  "studentId": "...",
  "classGroupId": "...",
  "assessedAt": "2026-03-04",
  "score": 8.5,
  "rubricLabel": "Ritmo",
  "comment": "Bom progresso"
}
```
Teacher: `teacherId` = self; student deve ser acessível (enrollment).

### `GET /assessments`
Query: `studentId` e/ou `classGroupId`. Resposta inclui `studentName`, `classGroupName`, `updatedAt`.  
Professor (não staff): sem `classGroupId`, só avaliações próprias ou de turmas que ele dono; com `classGroupId`, exige acesso à turma.

### `POST /assessments/batch`
Cada item exige matrícula **vigente na data** na turma. Com `classGroupId` em `POST /assessments`, a mesma regra vale.
```json
{
  "classGroupId": "...",
  "assessedAt": "2026-03-04",
  "rubricLabel": "Participação",
  "items": [
    { "studentId": "...", "score": 9, "comment": "..." }
  ]
}
```

### `PATCH /assessments/:id`
Campos opcionais: `assessedAt`, `score`, `rubricLabel`, `comment`, `clearScore` (bool).  
Acesso: staff, autor, ou quem tem acesso à turma da avaliação.  
Hard delete não exposto na UI atual.

---

## Avisos / WhatsApp

### `POST /notices`
```json
{
  "title": "Recital de junho",
  "body": "Olá! Lembrete do recital dia 20/06 às 19h.",
  "segment": "CLASS_GROUP",
  "classGroupId": "...",
  "scheduledAt": null
}
```
Efeito: cria `notice` + gera `message_jobs` PENDING para cada destinatário elegível:
- telefone: preferir `guardian_phone_e164` se preenchido, senão `phone_e164`
- pular se `whatsapp_opt_in = false` → job `SKIPPED`
- teacher só segmenta turmas próprias / MY_STUDENTS; `EXPLICIT_PHONES` é exclusivo de staff

### Worker (interno)
0. Lê a configuração efetiva (`whatsapp_settings`, senão env). Fila pausada ou credencial ausente mantém os jobs `PENDING` sem gastar tentativas
1. `SELECT … FOR UPDATE SKIP LOCKED` onde `status=PENDING AND next_attempt_at <= now()`
2. Chama `WhatsAppGateway.send`
3. Sucesso → `SENT` + `provider_message_id`
4. Falha → `attempts++`, backoff (1m, 5m, 30m, 2h), após N=5 → `FAILED`; erro permanente da Meta (token, modelo, número) → `FAILED` na hora
5. Log estruturado; sem retry infinito

### `GET /notices/:id/jobs` — status agregado para a UI

### `GET /notices/channel`
Qualquer usuário autenticado. `{ mode: "fake" | "cloud", paused: bool }`.

### Configuração do WhatsApp (staff)
| Rota | Efeito |
|------|--------|
| `GET /settings/whatsapp` | Configuração, `hasAccessToken`, `accessTokenHint` (4 últimos), `lastCheck` e `queue`. Nunca devolve o token |
| `PUT /settings/whatsapp` | Grava `provider`, `sendingEnabled`, `phoneNumberId`, `apiVersion`, `accessToken` (vazio mantém), `messageFormat` (`template` \| `text`), `templateName`, `templateLanguage`, `templateParams` (0–2). Ao passar para `cloud`, jobs pendentes da simulação viram `SKIPPED` |
| `DELETE /settings/whatsapp/token` | Remove o token e volta para `fake` |
| `POST /settings/whatsapp/check` | Consulta o número na Meta e grava `lastCheck` |
| `POST /settings/whatsapp/test-message` | `{ phoneE164 }` → `{ ok, detail }`. Usa as credenciais salvas mesmo em simulação |

Testes limitados a 10 por usuário a cada 10 minutos. Auditoria: `settings.whatsapp.*`.

---

## Fluxos críticos (resumo)

```mermaid
sequenceDiagram
  participant UI as React / Ant Design
  participant API as FastAPI
  participant DB as Postgres
  participant W as Worker
  participant WA as WhatsAppGateway

  Note over UI,DB: Matrícula
  UI->>API: POST enrollment
  API->>DB: check class.teacher_id + unique ACTIVE
  API-->>UI: 201 Enrollment

  Note over UI,DB: Frequência
  UI->>API: POST attendance-sessions
  API->>DB: ownership + records
  API-->>UI: 201 Session

  Note over UI,WA: Aviso WhatsApp
  UI->>API: POST notices
  API->>DB: notice + message_jobs
  W->>DB: claim PENDING jobs
  W->>WA: send
  WA-->>W: ok/fail
  W->>DB: SENT/FAILED
```

## Contratos compartilhados

- Schemas Pydantic + routers FastAPI em `services/api/app/` (fonte da verdade HTTP).
- Modelos SQLAlchemy em `services/api/app/models/` (fonte da verdade DB).
- Cliente tipado ad hoc em `apps/web/src/api/client.ts`.
