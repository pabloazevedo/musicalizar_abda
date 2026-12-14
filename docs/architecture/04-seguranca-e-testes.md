# 4. Plano de Segurança e Matriz de Testes — Musicalizar - Abda

## Controles obrigatórios (v1)

| Área | Controle |
|------|----------|
| Autenticação | Argon2id; JWT access curto; refresh rotacionado; logout invalida refresh |
| Autorização | RBAC `COORDINATOR` \| `TEACHER` \| `SYSTEM_ANALYST` + filtro de ownership em toda query mutável/leitura sensível |
| Anti-IDOR | Testes que tentam acessar UUID de outro professor → `404` ou `403` (nunca vazamento parcial) |
| Validação | DTO/class-validator (ou Zod) em toda entrada; E.164; enums fechados; pageSize ≤ 100 |
| Rate limit | Login e `POST /notices` limitados por IP/user (ex. 10/min login, 30/min notices) |
| Segredos | Só via env; `.env` no `.gitignore`; exemplos em `.env.example`; scan em CI |
| Auditoria | `audit_logs` em login falho (agregado), CRUD sensível, disparo WhatsApp |
| Transporte | HTTPS em deploy; cookies Secure/HttpOnly se refresh via cookie |
| WhatsApp | Respeitar `whatsapp_opt_in`; sem enviar a números fora do segmento autorizado |
| Headers | Helmet (API); CORS allowlist dos origins do app |

## Matriz de testes por módulo

Legenda: **U** unit · **I** integração · **S** segurança · **C** roda em container

| Módulo | Cenário | Tipo | C |
|--------|---------|------|---|
| Auth | login ok / senha inválida / user inativo | I/S | sim |
| Auth | refresh expirado / reuso de refresh rotacionado | I/S | sim |
| Auth | brute-force → rate limit | S | sim |
| Students | teacher lista só alunos matriculados nele | I/S | sim |
| Students | teacher GET/PATCH aluno de outro → 403/404 | S | sim |
| ClassGroups | teacher cria turma (self); não altera turma alheia | I/S | sim |
| Enrollments | matrícula duplicada ACTIVE → 409 | I | sim |
| Attendance | sessão só em turma própria; alunos só matriculados | I/S | sim |
| Assessments | teacher não lê/edita avaliação de outro | S | sim |
| Notices | segment CLASS_GROUP alheia → 403 | S | sim |
| Notices | opt-out → job SKIPPED, sem chamada ao gateway | I | sim |
| Worker | falha provider → retry/backoff; após N → FAILED | I | sim |
| Validation | phone inválido, score fora de faixa, XSS em text | S | sim |
| Secrets | pipeline falha se `.env` ou chave commitada | S | sim |
| Flutter | smoke login + lista turmas (integration driver opcional Fase 2) | I | sim* |

\* Flutter widget/golden podem rodar em container Linux; builds desktop/mobile nativos ficam no gate de release, não no smoke CI mínimo da Fase 1.

## Pirâmide e comando único

```
scripts/test-all.sh
  └─ docker compose -f docker/docker-compose.test.yml run --rm …
       · api-unit
       · api-integration   (Postgres de teste)
       · api-security      (suite anti-IDOR + auth)
       · (opcional) flutter-test
```

Critério de verde: exit code 0 em todas as suítes obrigatórias da Fase 1 (API U+I+S).

## Dados de fixture para anti-IDOR

Sempre seedar no compose de teste:

- `teacher_a`, `teacher_b`, `coordinator`
- turma e aluno só de A; turma e aluno só de B
- avaliação e notice só de A

Todo teste S de isolamento autentica como B e tenta IDs de A.

## Fora de escopo de segurança na Fase 1

- MFA, SSO, WAF cloud, pentest externo formal
- RLS Postgres (avaliar na Fase 2 se a suíte S exigir defesa em profundidade extra)
