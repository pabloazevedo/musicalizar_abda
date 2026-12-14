# ADR-002 — Isolamento por professor

- **Status:** Aceito
- **Sistema:** Musicalizar - Abda
- **Data:** 2026-03-04

## Contexto

Professores não podem ver ou alterar dados acadêmicos de colegas. Coordenação precisa de visão global auditada.

## Decisão

- Papéis: `TEACHER` | `COORDINATOR` | `SYSTEM_ANALYST`
- Perfil `Teacher` é ortogonal ao papel: coordenador/analista podem ser professores; professor pode passar a coordenador/analista mantendo o perfil docente
- Ownership via `class_groups.teacher_id` e `assessments.teacher_id`
- Aluno visível ao teacher só com enrollment ACTIVE em turma própria
- Enforcement obrigatório na API; RLS Postgres opcional na Fase 2
- Suite anti-IDOR obrigatória em containers

## Consequências

- Toda query sensível carrega filtro de contexto.
- IDs previsíveis (UUID) não bastam como autorização — testes S bloqueiam regressão.
