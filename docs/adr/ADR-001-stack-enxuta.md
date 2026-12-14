# ADR-001 — Stack enxuta multiplataforma

- **Status:** Aceito (revisado 2026-05-14)
- **Sistema:** Musicalizar - Abda
- **Data:** 2026-03-04 · **Revisão:** 2026-05-14

## Contexto

Precisamos de UI de gestão acadêmica com backend simples, segregação por professor, baixa manutenção e stack amplamente difundida (Python).

## Decisão

- Cliente: **React + Ant Design** (web admin pt-BR)
- API: **FastAPI** + **SQLAlchemy 2** + **Alembic** + **PostgreSQL**
- Jobs WhatsApp: tabela + worker Python (sem broker)
- Tudo testável via **Docker Compose**

## Consequências

- Backend Python; frontend TypeScript com Ant Design.
- Contratos REST `/api/v1` preservados (RBAC + perfil docente ortogonal).
- Sem microsserviços; scaling vertical e um worker replica bastam na v1.
