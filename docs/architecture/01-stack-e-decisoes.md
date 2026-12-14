# 1. Decisões de Arquitetura e Stack — Musicalizar - Abda

## Decisão principal

| Camada | Escolha | Motivo prático |
|--------|---------|----------------|
| App cliente | **Flutter** + **Material Design 3** | Um código → Windows, macOS, Android e iOS; M3 nativo; baixa duplicação de UI |
| API | **NestJS** (TypeScript) + módulos por domínio | Tipagem forte, RBAC claro, um único processo HTTP |
| Persistência | **PostgreSQL 16** + **Prisma** | Relacional simples, migrações versionadas, constraints reais |
| Auth | **JWT** (access curto) + refresh em cookie/httpOnly (desktop/web) ou secure storage (mobile) | Stateless na API; sem IdP externo na v1 |
| Jobs WhatsApp | Tabela `message_jobs` + worker no mesmo processo (ou container irmão) | Retentativas sem Redis/Kafka; zero event bus |
| WhatsApp provider | Adapter atrás de interface `WhatsAppGateway` (oficial Cloud API ou Evolution) | Troca de provedor sem reescrever regras de negócio |
| Observabilidade v1 | Logs estruturados JSON + tabela de auditoria | Suficiente para diagnosticar; sem stack APM |
| Empacote/teste | **Docker Compose** para API, DB, worker e suítes de teste | “Teste tudo em containers” é regra oficial |

## Topologia (monólito modular)

```
┌─────────────────────────────────────────────────────────┐
│  Flutter (M3) — Windows / macOS / Android / iOS         │
└──────────────────────────┬──────────────────────────────┘
                           │ HTTPS / JSON
┌──────────────────────────▼──────────────────────────────┐
│  NestJS API (container `api`)                           │
│  Auth · Students · Classes · Attendance · Assessments   │
│  Notices · Audit                                        │
└──────────────┬─────────────────────┬────────────────────┘
               │                     │
               ▼                     ▼
        PostgreSQL            Worker WhatsApp
        (container `db`)      (container `worker`)
                              lê message_jobs,
                              chama WhatsAppGateway
```

**Não usamos:** microsserviços, message broker, GraphQL, BFF separado, ORM + repository genérico extra além do Prisma.

## Estrutura de repositório (alvo Fase 1)

```
musicalizar_abda/
├── apps/
│   └── mobile/                 # Flutter (nome de pasta; cobre desktop também)
├── services/
│   └── api/                    # NestJS + Prisma + worker entrypoint
├── docker/
│   ├── docker-compose.yml      # runtime local
│   └── docker-compose.test.yml # suítes em containers
├── docs/                       # especificação de referência (este Prompt 0)
└── scripts/
    └── test-all.sh             # sobe compose.test e roda tudo
```

## Convenções globais

- Idioma de UI: **pt-BR**.
- Telefones: **E.164** (`+5511999999999`).
- IDs: UUID v7 (ou UUID v4 se Prisma/driver limitar; padronizar na Fase 1).
- Timezone de negócio: `America/Sao_Paulo`; persistir timestamps em **UTC**.
- Erros de API: envelope `{ "error": { "code", "message", "details?" } }`.
- Paginação: `?page=&pageSize=` (máx. 100); resposta `{ data, meta: { page, pageSize, total } }`.

## Justificativa de simplicidade

| Alternativa rejeitada | Por quê |
|-----------------------|---------|
| React Native + 2 backends desktop | Mais toolchains, mais manutenção |
| Microsserviços por módulo | Overhead operacional sem ganho nesta escala |
| Redis + Bull + Kafka | Jobs em tabela Postgres cobrem retentativa |
| Supabase/Firebase como core | Isolamento por professor e auditoria ficam menos explícitos |

Ver ADRs em `docs/adr/`.
