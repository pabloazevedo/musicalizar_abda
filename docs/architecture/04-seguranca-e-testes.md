# 4. Plano de Segurança e Matriz de Testes — Musicalizar - Abda

## Controles obrigatórios (v1)

| Área | Controle |
|------|----------|
| Autenticação | Argon2id; JWT access curto; refresh rotacionado; logout invalida refresh |
| Autorização | RBAC `COORDINATOR` \| `TEACHER` \| `SYSTEM_ANALYST` + filtro de ownership em toda query mutável/leitura sensível |
| Anti-IDOR | Testes que tentam acessar UUID de outro professor → `404` ou `403` (nunca vazamento parcial) |
| Validação | Pydantic em toda entrada; E.164; enums fechados; pageSize ≤ 100 |
| Rate limit | Login e `POST /notices` limitados por IP/user (ex. 10/min login, 30/min notices) |
| Segredos | Só via env; `.env` no `.gitignore`; exemplos em `.env.example`; scan em CI |
| Auditoria | `audit_logs` em login falho (agregado), CRUD sensível, disparo WhatsApp |
| Transporte | HTTPS em deploy; cookies Secure/HttpOnly se refresh via cookie |
| WhatsApp | Respeitar `whatsapp_opt_in`; sem enviar a números fora do segmento autorizado; token da API criptografado e somente escrita |
| Headers | CORS allowlist dos origins do app web |

## Estado implementado (dez/2026)

| Controle | Onde | Teste |
|----------|------|-------|
| Limite de login: 5 falhas por conta e 20 por IP em 15 min → `429 TOO_MANY_ATTEMPTS` + `Retry-After` | `app/core/rate_limit.py`, `routers/auth.py` | `tests/security/test_login_bruteforce.py` |
| Login sem enumeração de e-mail (mesmo custo Argon2 e mesma resposta) | `security.burn_password_check` | idem |
| Falha de login auditada (`auth.login_failed` com IP) | `routers/auth.py` | — |
| IP real do cliente vem do nginx (`X-Real-IP`) | `apps/web/nginx.conf` | — |
| Anti-IDOR em alunos, documentos, turmas, matrículas, chamadas, avaliações, avisos e exportações | `core/access.py` | `tests/security/test_access_control.py` |
| RBAC: rotas de staff e analista; papel do token não é confiável (lido do banco) | `core/deps.py` | idem |
| Tokens forjados, `alg=none`, expirados e de usuário inexistente → 401 | `core/security.py` | idem |
| Produção recusa `JWT_ACCESS_SECRET` padrão ou com menos de 32 caracteres; `/docs` e `/openapi.json` desligados | `core/config.py`, `main.py` | `tests/unit/test_security_guards.py` |
| Seed em produção exige `SEED_ACCOUNT_PASSWORD` (≥ 12); senha some do servidor após a 1ª subida | `scripts/seed.py`, `aws-*.sh` | idem |
| Headers: CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `server_tokens off` | `apps/web/nginx.conf` | e2e |
| Varredura de segredos (gitleaks) no histórico git e na árvore | `.gitleaks.toml`, `secrets-scan` | `test-all` |
| CVEs de dependências (pip-audit e npm audit) | `deps-audit-api`, `deps-audit-web` | `test-all` |

Falhas encontradas pela suíte e corrigidas:

1. Professor matriculava aluno de outro professor na própria turma e, com isso, passava a ver dados e documentos desse aluno. Agora matricular exige acesso ao aluno.
2. Coordenação conseguia se promover (ou promover outro) a Analista de Sistemas via `/teachers`. Agora só um analista concede esse papel.
3. Coordenação conseguia trocar a senha de uma conta de analista via `/teachers`. Agora só um analista altera contas de analista.
4. Dependências com CVEs: Starlette/FastAPI, python-multipart, PyJWT, pytest e React Router (atualizado para v7).

Pendências conhecidas:

- O limite de login fica em memória, então vale para uma única instância da API. Com mais réplicas, mover para Redis ou Postgres.
- Sem HTTPS no deploy AWS atual (só porta 80). Antes de dados reais, Certbot no host ou Cloudflare na frente do IP. CloudFront com AWS WAF ficou de fora: na fatura de dez/2026 o WAF foi o maior custo e não faz parte da stack.
- O container da API roda como root.
- Ainda não há refresh token nem revogação de JWT (o TTL é de 15 min, e usuário desativado perde acesso na hora porque o token é checado no banco).
- Ainda não há DAST (ex.: OWASP ZAP) nem pentest externo.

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
       · api-security      (suite anti-IDOR + auth, marker `security`)
       · deps-audit-api / deps-audit-web  (pip-audit, npm audit)
       · secrets-scan      (gitleaks)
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
