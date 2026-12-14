# ADR-004 — Testes em containers

- **Status:** Aceito
- **Sistema:** Musicalizar - Abda
- **Data:** 2026-03-04

## Contexto

Ambientes divergentes (dev local vs CI) quebram confiança. O Prompt 0 exige testar tudo em containers.

## Decisão

- `docker/docker-compose.test.yml` orquestra db de teste + suítes API (unit, integration, security)
- `scripts/test-all.sh` é o único entrypoint oficial de verificação
- Seeds anti-IDOR sempre aplicados antes da suite S
- Flutter test básico em container Linux na Fase 1; builds nativos de store/desktop no gate de release

## Consequências

- Desenvolvedores e agentes validam com o mesmo comando.
- Requer Docker disponível; não é opcional para merge na Fase 1+.
