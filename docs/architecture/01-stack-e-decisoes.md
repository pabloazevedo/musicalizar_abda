# 1. Decisões de Arquitetura e Stack — Musicalizar - Abda

## Decisão principal

| Camada | Escolha | Motivo prático |
|--------|---------|----------------|
| App cliente | **React + Ant Design** | UI admin rica; SPA via nginx `:8080`; API Python intacta |
| API | **FastAPI** (Python) + routers por domínio | Tipagem Pydantic, RBAC claro, um único processo HTTP |
| Persistência | **PostgreSQL 16** + **SQLAlchemy 2** + **Alembic** | Relacional simples, migrações versionadas, constraints reais |
| Auth | **JWT** (access curto) | Stateless na API; sem IdP externo na v1 |
| Jobs WhatsApp | Tabela `message_jobs` + worker (container irmão) | Retentativas sem Redis/Kafka |
| WhatsApp provider | Adapter `WhatsAppGateway` (`fake` \| `cloud`) | Troca de provedor sem reescrever regras |
| Empacote/teste | **Docker Compose** | API, DB, worker, web e pytest |
| Produção AWS (v1) | **1× EC2 + Compose + S3** | Baixo custo; sem ALB/NAT/RDS (ADR-005) |

## Topologia (monólito modular)

```
┌─────────────────────────────────────────────────────────┐
│  React + Ant Design — web admin (:8080)                 │
└──────────────────────────┬──────────────────────────────┘
                           │ HTTP / JSON
┌──────────────────────────▼──────────────────────────────┐
│  FastAPI (container `api`)                              │
│  Auth · Students · Classes · Attendance · Assessments   │
│  Notices · Audit                                        │
└──────────────┬─────────────────────┬────────────────────┘
               │                     │
               ▼                     ▼
        PostgreSQL            Worker WhatsApp
        (container `db`)      (container `worker`)
```

**Não usamos:** microsserviços, message broker, GraphQL, BFF separado.

## Estrutura de repositório

```
musicalizar_abda/
├── apps/
│   └── web/                    # React + Ant Design
├── services/
│   └── api/                    # FastAPI + SQLAlchemy + worker entrypoint
├── docker/
│   └── docker-compose.yml
└── docs/
```

## Convenções globais

- Idioma de UI: **pt-BR**.
- Telefones: **E.164** (`+5511999999999`).
- IDs: UUID.
- Timezone de negócio: `America/Sao_Paulo`; timestamps em **UTC**.
- Erros de API: envelope `{ "error": { "code", "message", "details?" } }`.
- Papel (`role`) e perfil docente (`Teacher` / `isTeacher`) são **ortogonais**.
