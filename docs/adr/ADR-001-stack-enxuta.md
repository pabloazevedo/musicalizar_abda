# ADR-001 — Stack enxuta multiplataforma

- **Status:** Aceito
- **Sistema:** Musicalizar - Abda
- **Data:** 2026-03-04

## Contexto

Precisamos de UI Material Design 3 em Windows, macOS, Android e iOS, com backend simples, segregação por professor e baixa manutenção.

## Decisão

- Cliente: **Flutter + M3**
- API: **NestJS + Prisma + PostgreSQL**
- Jobs WhatsApp: tabela + worker (sem broker)
- Tudo testável via **Docker Compose**

## Consequências

- Um time TypeScript no backend e Dart no cliente; contratos via OpenAPI.
- Sem microsserviços; scaling vertical e um worker replica bastam na v1.
