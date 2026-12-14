# ADR-003 — WhatsApp sem event bus

- **Status:** Aceito
- **Sistema:** Musicalizar - Abda
- **Data:** 2026-03-04

## Contexto

Avisos e eventos precisam chegar por WhatsApp com log, retentativa e opt-in, sem complexidade de mensageria distribuída.

## Decisão

- `notices` + `message_jobs` no Postgres
- Worker no mesmo repositório (container `worker`)
- Interface `WhatsAppGateway`; fake em testes, adapter real na Fase 2
- Backoff limitado (máx. 5 tentativas); status explícitos incluindo `SKIPPED` (sem opt-in)

## Consequências

- Operação simples de diagnosticar (SQL nos jobs).
- Throughput limitado ao que um worker + API do provedor aguentam — adequado à escola.
