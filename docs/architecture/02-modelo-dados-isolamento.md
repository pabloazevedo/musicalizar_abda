# 2. Modelo de Dados e Regras de Isolamento — Musicalizar - Abda

## Princípio de isolamento

> Cada professor só lê/escreve alunos, turmas, presenças, avaliações e avisos **vinculados a ele**, salvo papel de gestão/coordenação com autorização explícita.

A garantia é **em camadas** (banco + aplicação). Nenhuma camada sozinha basta.

## Entidades (ER lógico)

Papel (`User.role`) e perfil docente (`Teacher`, 1:1 com `User`) são ortogonais — não há tabela `StaffProfile` separada.

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#354463','primaryTextColor':'#fff','primaryBorderColor':'#2a3750','lineColor':'#727C92','secondaryColor':'#0B8A41','tertiaryColor':'#FAC033'}}}%%
erDiagram
  USER ||--o| TEACHER : "perfil docente 1:1"
  USER ||--o{ STUDENT : "created_by"
  USER ||--o{ NOTICE : "cria"
  USER ||--o{ AUDIT_LOG : "actor"
  USER ||--o{ CALENDAR_BREAK : "cria"
  USER ||--o{ STUDENT_DOCUMENT : "uploaded_by"
  USER ||--o{ ATTENDANCE_SESSION : "created_by"

  TEACHER ||--o{ CLASS_GROUP : "dono"
  TEACHER ||--o{ ASSESSMENT : "avalia"

  STUDENT ||--o{ ENROLLMENT : "matriculado"
  STUDENT ||--o{ ATTENDANCE_RECORD : "presenca"
  STUDENT ||--o{ ASSESSMENT : "avaliado"
  STUDENT ||--o{ STUDENT_DOCUMENT : "anexos"

  CLASS_GROUP ||--o{ ENROLLMENT : "turma"
  CLASS_GROUP ||--o{ ATTENDANCE_SESSION : "sessoes"
  CLASS_GROUP ||--o{ ASSESSMENT : "contexto"
  CLASS_GROUP ||--o{ NOTICE : "segmento"
  CLASS_GROUP ||--o{ CALENDAR_BREAK : "pausa"

  ATTENDANCE_SESSION ||--o{ ATTENDANCE_RECORD : "registros"
  NOTICE ||--o{ MESSAGE_JOB : "envios"

  USER {
    uuid id PK
    citext email UK
    enum role
    bool is_active
  }
  TEACHER {
    uuid id PK_FK
    text cpf UK
    text phone_e164
  }
  STUDENT {
    uuid id PK
    text full_name
    text cpf UK
    bool whatsapp_opt_in
    bool lgpd_consent
  }
  CLASS_GROUP {
    uuid id PK
    text name
    uuid teacher_id FK
    bool is_active
  }
  ENROLLMENT {
    uuid id PK
    uuid class_group_id FK
    uuid student_id FK
    enum status
  }
  ATTENDANCE_SESSION {
    uuid id PK
    uuid class_group_id FK
    date session_date
    enum status
  }
  ATTENDANCE_RECORD {
    uuid id PK
    uuid session_id FK
    uuid student_id FK
    enum status
  }
  ASSESSMENT {
    uuid id PK
    uuid student_id FK
    uuid teacher_id FK
    uuid class_group_id FK
    numeric score
  }
  NOTICE {
    uuid id PK
    uuid created_by_user_id FK
    enum segment
  }
  MESSAGE_JOB {
    uuid id PK
    uuid notice_id FK
    enum status
    text to_phone_e164
  }
  STUDENT_DOCUMENT {
    uuid id PK
    uuid student_id FK
    enum kind
    text storage_path
  }
  CALENDAR_BREAK {
    uuid id PK
    enum kind
    date start_date
    date end_date
    uuid class_group_id FK
  }
  AUDIT_LOG {
    uuid id PK
    uuid actor_user_id FK
    text action
    jsonb meta
  }
```

### Legenda de cores (grupos conceituais)

| Cor | Grupo | Entidades |
|-----|--------|------------|
| Azul | Identidade / RBAC | `User`, `Teacher` |
| Verde | Acadêmico core | `Student`, `ClassGroup`, `Enrollment` |
| Âmbar | Frequência | `AttendanceSession`, `AttendanceRecord` |
| Roxo | Avaliação | `Assessment` |
| Ciano | Comunicação | `Notice`, `MessageJob` |
| Rosa | Documentos / calendário | `StudentDocument`, `CalendarBreak` |
| Cinza | Auditoria | `AuditLog` |

> O renderer Mermaid de `erDiagram` não aplica `classDef` de forma confiável em todos os viewers; use a legenda acima. Em diagramas de fluxo (ver `11-arquitetura-visual.md`) as cores entram via `style` / `classDef`.

## Tabelas (v1)

### `users`
| Coluna | Tipo | Notas |
|--------|------|-------|
| id | uuid PK | |
| email | citext unique | login |
| password_hash | text | argon2id |
| role | enum `COORDINATOR` \| `TEACHER` \| `SYSTEM_ANALYST` | autorização RBAC (ortogonal ao perfil docente) |
| is_active | bool | |
| created_at / updated_at | timestamptz | UTC |

### `teachers`
| Coluna | Tipo | Notas |
|--------|------|-------|
| id | uuid PK | = user.id (1:1); qualquer `role` pode ter ou não perfil docente |
| cpf | text unique | 11 dígitos, validado |
| phone_e164 | text | celular BR E.164 |
| cep / address_* / address_uf | text | endereço BR opcional (completo se CEP) |

### `students`
| Coluna | Tipo | Notas |
|--------|------|-------|
| id | uuid PK | |
| full_name | text | |
| cpf | text unique | obrigatório, validado |
| email | text null | |
| birth_date | date null | menor de 18 ⇒ responsável obrigatório |
| phone_e164 | text | celular BR E.164 |
| cep / address_* / address_uf | text | endereço BR opcional |
| guardian_name / guardian_cpf / guardian_phone_e164 | text null | |
| whatsapp_opt_in | bool default false | consentimento |
| notes | text null | |
| created_by_user_id | uuid FK users | auditoria de criação |
| created_at / updated_at | timestamptz | |

### `class_groups` (turmas)
| Coluna | Tipo | Notas |
|--------|------|-------|
| id | uuid PK | |
| name | text | |
| teacher_id | uuid FK teachers **NOT NULL** | dono da turma |
| instrument_or_subject | text null | |
| weekday | smallint null | 0–6 opcional |
| starts_at_local | time null | |
| is_active | bool | |
| created_at / updated_at | timestamptz | |

**Índice:** `(teacher_id, is_active)`.

### `enrollments` (matrícula)
| Coluna | Tipo | Notas |
|--------|------|-------|
| id | uuid PK | |
| class_group_id | uuid FK | |
| student_id | uuid FK | |
| status | enum `ACTIVE` \| `PAUSED` \| `ENDED` | |
| enrolled_at | date | |
| ended_at | date null | |
| UNIQUE(class_group_id, student_id) where status='ACTIVE' | | parcial ou regra app+unique composto |

**Índice:** `(student_id)`, `(class_group_id)`.

### `attendance_sessions`
| Coluna | Tipo | Notas |
|--------|------|-------|
| id | uuid PK | |
| class_group_id | uuid FK | |
| session_date | date | |
| notes | text null | |
| created_by_user_id | uuid FK | |
| UNIQUE(class_group_id, session_date) | | |

### `attendance_records`
| Coluna | Tipo | Notas |
|--------|------|-------|
| id | uuid PK | |
| session_id | uuid FK | |
| student_id | uuid FK | |
| status | enum `PRESENT` \| `ABSENT` \| `LATE` \| `EXCUSED` | |
| UNIQUE(session_id, student_id) | | |

### `assessments`
| Coluna | Tipo | Notas |
|--------|------|-------|
| id | uuid PK | |
| student_id | uuid FK | |
| teacher_id | uuid FK | dono do registro |
| class_group_id | uuid FK null | contexto opcional |
| assessed_at | date | |
| score | numeric(5,2) null | ou escala livre |
| rubric_label | text null | ex. “técnica”, “ritmo” |
| comment | text | |
| created_at | timestamptz | |

**Índice:** `(teacher_id, assessed_at DESC)`, `(student_id)`.

### `notices` (comunicados/eventos)
| Coluna | Tipo | Notas |
|--------|------|-------|
| id | uuid PK | |
| created_by_user_id | uuid FK | |
| title | text | |
| body | text | |
| segment | enum `MY_STUDENTS` \| `CLASS_GROUP` \| `EXPLICIT_PHONES` | |
| class_group_id | uuid null | se segment=CLASS_GROUP |
| scheduled_at | timestamptz null | |
| created_at | timestamptz | |

### `message_jobs`
| Coluna | Tipo | Notas |
|--------|------|-------|
| id | uuid PK | |
| notice_id | uuid FK null | |
| to_phone_e164 | text | |
| payload | jsonb | texto final |
| status | enum `PENDING` \| `SENDING` \| `SENT` \| `FAILED` \| `SKIPPED` | |
| attempts | int | |
| next_attempt_at | timestamptz | |
| last_error | text null | |
| provider_message_id | text null | |
| created_at / updated_at | timestamptz | |

**Índice:** `(status, next_attempt_at)` para o worker.

### `whatsapp_settings` (linha única, `id = 1`)
| Coluna | Tipo | Notas |
|--------|------|-------|
| provider | text | `fake` \| `cloud` |
| sending_enabled | bool | `false` segura a fila |
| phone_number_id / api_version | text | Cloud API da Meta |
| access_token_encrypted | text null | Fernet; chave de `SETTINGS_ENCRYPTION_KEY` ou derivada de `JWT_ACCESS_SECRET` |
| message_format | text | `template` \| `text` |
| template_name / template_language / template_params | text / text / int | modelo aprovado |
| last_check_at / last_check_ok / last_check_detail | | último teste de conexão |
| updated_by_user_id / updated_at | | |

### `student_documents`
| Coluna | Tipo | Notas |
|--------|------|-------|
| id | uuid PK | |
| student_id | uuid FK | |
| kind | enum `REGISTRATION_FORM` \| `SOCIAL_RECORD` | ficha / prontuário |
| original_filename | text | |
| content_type | text | |
| storage_path | text | local ou chave S3 |
| size_bytes | int | |
| uploaded_by_user_id | uuid FK users | |
| created_at / updated_at | timestamptz | |
| UNIQUE(student_id, kind) | | um arquivo por tipo |

### `calendar_breaks`
| Coluna | Tipo | Notas |
|--------|------|-------|
| id | uuid PK | |
| kind | enum `SERVICE_PAUSE` \| `ACTIVITY_SUSPENSION` \| `OTHER` | pausa de serviço (não recesso geral) |
| name | text | |
| start_date / end_date | date | |
| class_group_id | uuid FK null | se nulo, aplica a todos (uso excepcional) |
| notes | text null | |
| created_by_user_id | uuid FK | |
| created_at / updated_at | timestamptz | |

### `audit_logs`
| Coluna | Tipo | Notas |
|--------|------|-------|
| id | uuid PK | append-only |
| actor_user_id | uuid | |
| action | text | ex. `student.update` |
| entity_type | text | |
| entity_id | uuid | |
| meta | jsonb | sem segredos |
| created_at | timestamptz | |

## Como o isolamento é garantido

### No banco
1. Toda turma tem `teacher_id` obrigatório.
2. Presença e matrícula dependem de `class_group` → herdam o professor dono.
3. Avaliação carrega `teacher_id` explícito (não só via turma).
4. (Opcional Fase 2) Row Level Security (RLS) no Postgres com `app.current_user_id` / `app.role` — **não obrigatório na Fase 1** se a API filtrar de forma testada.

### Na aplicação (obrigatório)
1. Middleware JWT → `AuthContext { userId, role }`.
2. Repositórios/serviços de professor **sempre** filtram:
   - `class_groups.teacher_id = ctx.userId`
   - assessments / notices criados pelo professor
   - students acessíveis só via enrollment em turmas do professor **ou** vínculo explícito `student_teachers` se introduzido
3. Coordenador (`COORDINATOR`) pode operar globalmente; ações sensíveis vão para `audit_logs`.
4. Rotas usam o ID do recurso da URL **e** validam ownership; nunca confiar só no body.

### Vínculo aluno ↔ professor (regra v1)

Um professor acessa um aluno se **criou o aluno** (`created_by_user_id`) **ou** existe `enrollment` ACTIVE em alguma `class_group` onde `teacher_id = professor`.

Coordenador acessa todos.

Matrícula: professor só precisa ser dono da turma; o aluno deve existir (pode ter sido criado pela coordenação).

## Normalização

- 3FN suficiente: alunos, turmas, matrículas, sessões e registros separados.
- Sem JSON “mágico” para dados acadêmicos core (exceto `payload`/`meta` de jobs e auditoria).
