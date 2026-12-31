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

## Atualização (2026-12-31)

- `CloudWhatsAppGateway` envia pela WhatsApp Cloud API oficial da Meta, com host fixo `graph.facebook.com`.
- A configuração fica em `whatsapp_settings`, editada na tela Configurações; as variáveis `WHATSAPP_*` só valem enquanto nada foi salvo.
- O padrão é modelo aprovado, exigido pela Meta para mensagens iniciadas pela instituição.
- Sem webhook de status: `SENT` significa que a Meta aceitou a mensagem.
