# Fase 2 — Musicalizar - Abda

> Escopo histórico da Fase 2; implementação vigente: FastAPI + React/Ant Design.

**Objetivo:** fluxos do dia a dia usáveis no app, adapter WhatsApp real (com fake nos testes), hardening leve de deploy.

## Escopo

| Item | Decisão |
|------|---------|
| UI | Login, turmas, alunos (CRUD leve), matrícula, frequência, avaliações, avisos + status de jobs |
| Visibilidade aluno | Teacher vê alunos **criados por ele** OU com enrollment ACTIVE em turma própria |
| WhatsApp | Cloud API (Meta) configurada na tela Configurações; `WHATSAPP_GATEWAY=fake\|cloud` vale só como padrão inicial; fake permanece default em teste |
| RLS Postgres | Adiado (defesa em profundidade); API + suite anti-IDOR continuam obrigatórias |
| Rate limit | Já via Throttler; documentar valores de deploy em `.env.example` |
| Release builds | Script `scripts/build-release.sh` documenta comandos Flutter por plataforma (roda onde SDK existir; CI opcional) |

## Gate Fase 2

`./scripts/test-all.sh` verde (unit + integration + security + flutter), incluindo novos fluxos UI cobertos por testes de widget/API.
