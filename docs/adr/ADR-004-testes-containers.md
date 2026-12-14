# ADR-004 — Testes em containers

- **Status:** Aceito (revisado 2026-05-14)
- **Sistema:** Musicalizar - Abda
- **Data:** 2026-03-04 · **Revisão:** 2026-05-14

## Contexto

Ambientes divergentes (dev local vs CI) quebram confiança. Validar tudo em containers.

## Decisão

- `docker/docker-compose.test.yml` orquestra foundation-check + imagem API + `pytest`
- `scripts/test-all.sh` é o entrypoint oficial de verificação
- Runtime local: `docker/docker-compose.yml` (db, api, worker, web Ant Design)

## Consequências

- Desenvolvedores e agentes validam com o mesmo comando.
- Requer Docker disponível.
