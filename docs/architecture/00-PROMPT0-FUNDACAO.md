# Prompt 0 — Fundação Oficial — Musicalizar - Abda

**Sistema:** Musicalizar - Abda  
**Domínio:** Gestão e Controle de Escola de Música  
**Status:** BASELINE OFICIAL  
**Versão do documento:** 0.1.0 · **Versão do produto:** ver [`VERSION`](../../VERSION)  
**Papel deste documento:** especificação de referência. Nenhum agente altera contratos compartilhados (schema, endpoints, payloads, RBAC) sem atualizar estes docs e alinhar com o Orquestrador.

## Premissa central

- Simples de usar, direto e fácil de manter.
- Proibido: microsserviços, event buses pesados, camadas abstratas genéricas, dependências supérfluas.
- Em dúvida entre duas abordagens → escolher a mais simples, explícita e fácil de manter.
- **Toda validação automatizada roda em containers** (CI local e remota).

## Índice da fundação

| # | Documento | Conteúdo |
|---|-----------|----------|
| 1 | [01-stack-e-decisoes.md](./01-stack-e-decisoes.md) | Stack, ADRs, topologia em containers |
| 2 | [02-modelo-dados-isolamento.md](./02-modelo-dados-isolamento.md) | Entidades, relacionamentos, isolamento por professor |
| 3 | [03-contratos-e-fluxos.md](./03-contratos-e-fluxos.md) | API, payloads, fluxos críticos |
| 4 | [04-seguranca-e-testes.md](./04-seguranca-e-testes.md) | Segurança, matriz de testes, anti-IDOR |
| 5 | [05-matriz-agentes-fase1.md](./05-matriz-agentes-fase1.md) | Responsabilidades e gate Fase 1 → Fase 2 |
| 6 | [06-fase1-status.md](./06-fase1-status.md) | Status da implementação Fase 1 |
| 7 | [07-fase2.md](./07-fase2.md) | Escopo e gate da Fase 2 |
| 8 | [08-fase2-status.md](./08-fase2-status.md) | Status da implementação Fase 2 |
| 9 | [09-versionamento.md](./09-versionamento.md) | SemVer, CHANGELOG, tags e endpoints |

## ADRs

- [ADR-001 — Stack enxuta multiplataforma](../adr/ADR-001-stack-enxuta.md)
- [ADR-002 — Isolamento por professor](../adr/ADR-002-isolamento-professor.md)
- [ADR-003 — WhatsApp sem event bus](../adr/ADR-003-whatsapp-jobs.md)
- [ADR-004 — Testes em containers](../adr/ADR-004-testes-containers.md)

## Regra de alteração de contratos

1. Propor mudança no doc de referência correspondente.
2. Orquestrador valida impacto (DB ↔ Backend ↔ Frontend ↔ Segurança).
3. Só então agentes especializados implementam.
4. Testes do módulo + anti-IDOR devem passar em containers antes do merge.

## Fora de escopo neste Prompt 0

- Implementação completa do sistema.
- Telas finais, migrations reais de produção, integração WhatsApp live.
- Qualquer feature além da base de contratos, schema proposto e plano operacional.
