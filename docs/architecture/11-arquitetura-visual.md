# 11. Arquitetura visual — Musicalizar - Abda

Diagramas Mermaid (C4-ish / runtime / deploy). Cores alinhadas à identidade Abda: azul `#354463`, âmbar `#FAC033`, verde `#0B8A41`.

## Runtime local (Docker Compose)

Arquivo: `docker/docker-compose.yml`. Web em **8080**; API também em **3000**. Uploads em volume local (sem S3).

```mermaid
%%{init: {'theme':'base'}}%%
flowchart TB
  subgraph Client["🖥️ Cliente"]
    BROWSER["Browser"]
  end

  subgraph LocalCompose["🐳 docker-compose.yml"]
    subgraph Edge["Edge"]
      WEB["web<br/>nginx :8080→80"]
    end
    subgraph App["Aplicação"]
      API["api<br/>FastAPI :3000"]
      WORKER["worker<br/>python -m app.worker"]
    end
    subgraph Data["Dados"]
      DB[("db<br/>Postgres 16")]
      VOL[("volume uploads")]
    end
  end

  BROWSER -->|"HTTP :8080"| WEB
  WEB -->|"/api/* proxy"| API
  API --> DB
  WORKER --> DB
  API --> VOL
  WORKER --> VOL
  WORKER -.->|"WHATSAPP_GATEWAY=fake"| WAFAKE["Gateway fake"]

  classDef client fill:#354463,stroke:#2a3750,color:#fff
  classDef edge fill:#0B8A41,stroke:#086b32,color:#fff
  classDef app fill:#FAC033,stroke:#d4a020,color:#292943
  classDef data fill:#727C92,stroke:#555,color:#fff
  classDef ext fill:#CFD8DC,stroke:#546E7A,color:#263238

  class BROWSER client
  class WEB edge
  class API,WORKER app
  class DB,VOL data
  class WAFAKE ext

  style Client fill:#E8EEF5,stroke:#354463
  style LocalCompose fill:#FFF8E7,stroke:#FAC033
  style Edge fill:#E8F5E9,stroke:#0B8A41
  style App fill:#FFF8E1,stroke:#FAC033
  style Data fill:#ECEFF1,stroke:#727C92
```

## Runtime AWS (EC2 + Compose + S3)

Arquivo: `docker/docker-compose.aws.yml`. Só a porta **80** no host; documentos em **S3**. Detalhes: [`10-aws-deploy.md`](10-aws-deploy.md).

```mermaid
%%{init: {'theme':'base'}}%%
flowchart TB
  subgraph Internet["🌐 Internet"]
    USER["Usuário"]
  end

  subgraph AWS["☁️ AWS sa-east-1"]
    EIP["Elastic IP"]
    subgraph EC2["EC2 t4g.small · Docker Compose"]
      WEB2["web<br/>nginx :80"]
      API2["api<br/>FastAPI :3000"]
      WORKER2["worker WhatsApp"]
      DB2[("db Postgres<br/>volume EBS")]
    end
    S3[("S3 UploadsBucket<br/>docs assinados")]
    IAM["IAM Instance Role<br/>S3 + SSM"]
  end

  USER --> EIP
  EIP --> WEB2
  WEB2 -->|"proxy /api/"| API2
  API2 --> DB2
  WORKER2 --> DB2
  API2 -->|"Get/PutObject"| S3
  WORKER2 -.-> S3
  IAM -.->|"IMDSv2 hop=2"| API2
  IAM -.-> WORKER2

  classDef net fill:#354463,stroke:#2a3750,color:#fff
  classDef edge fill:#0B8A41,stroke:#086b32,color:#fff
  classDef app fill:#FAC033,stroke:#d4a020,color:#292943
  classDef data fill:#727C92,stroke:#555,color:#fff
  classDef aws fill:#FF9900,stroke:#cc7a00,color:#111

  class USER,EIP net
  class WEB2 edge
  class API2,WORKER2 app
  class DB2,S3 data
  class IAM aws

  style Internet fill:#E8EEF5,stroke:#354463
  style AWS fill:#FFF8E7,stroke:#FF9900
  style EC2 fill:#F5F5F5,stroke:#727C92
```

## Visão C4-ish (containers)

```mermaid
flowchart LR
  subgraph People["Pessoas"]
    PROF["Professor / Coordenação"]
  end

  subgraph System["Sistema Musicalizar-Abda"]
    WEB["Web SPA<br/>React + Ant Design<br/>servido por nginx"]
    API["API<br/>FastAPI + SQLAlchemy"]
    WRK["Worker<br/>MessageJob → WhatsApp"]
    PG[("Postgres")]
  end

  subgraph Ext["Externos"]
    S3["AWS S3<br/>(produção)"]
    WA["WhatsApp Gateway<br/>(fake | cloud)"]
  end

  PROF --> WEB
  WEB -->|REST /api/v1| API
  API --> PG
  WRK --> PG
  API --> S3
  WRK --> WA

  classDef people fill:#354463,stroke:#2a3750,color:#fff
  classDef sys fill:#0B8A41,stroke:#086b32,color:#fff
  classDef store fill:#FAC033,stroke:#d4a020,color:#292943
  classDef ext fill:#727C92,stroke:#555,color:#fff

  class PROF people
  class WEB,API,WRK sys
  class PG,S3 store
  class WA ext

  style People fill:#E8EEF5,stroke:#354463
  style System fill:#E8F5E9,stroke:#0B8A41
  style Ext fill:#ECEFF1,stroke:#727C92
```

## Camadas da aplicação

```mermaid
%%{init: {'theme':'base'}}%%
flowchart TB
  subgraph UI["UI — apps/web"]
    P1["Alunos / Ficha LGPD"]
    P2["Turmas: Matrícula · Chamada · Avaliação"]
    P3["Prestação · Calendário · Avisos"]
  end

  subgraph APILayer["API — services/api"]
    R["Routers + RBAC"]
    S["Services"]
    M["SQLAlchemy models"]
  end

  subgraph Persist["Persistência"]
    PG2[("Postgres")]
    FS["Uploads locais ou S3"]
  end

  UI --> R --> S --> M --> PG2
  S --> FS

  classDef ui fill:#354463,color:#fff
  classDef api fill:#0B8A41,color:#fff
  classDef store fill:#FAC033,color:#292943
  class P1,P2,P3 ui
  class R,S,M api
  class PG2,FS store

  style UI fill:#E8EEF5,stroke:#354463
  style APILayer fill:#E8F5E9,stroke:#0B8A41
  style Persist fill:#FFF8E7,stroke:#FAC033
```

## Fluxo de request típico

```mermaid
sequenceDiagram
  participant B as Browser
  participant N as nginx (web)
  participant A as FastAPI (api)
  participant P as Postgres
  participant W as Worker

  B->>N: GET / …
  N-->>B: SPA
  B->>N: GET/POST /api/v1/…
  N->>A: proxy /api/
  A->>P: SQL (isolamento teacher/role)
  P-->>A: rows
  A-->>B: JSON { data, meta }

  Note over W,P: Assíncrono — avisos WhatsApp
  W->>P: claim PENDING message_jobs
  W->>W: WhatsAppGateway.send
  W->>P: SENT / FAILED / SKIPPED
```

## MER — ver doc de dados

ER detalhado com entidades e legenda de cores: [`02-modelo-dados-isolamento.md`](02-modelo-dados-isolamento.md).

| Cor | Grupo |
|-----|--------|
| Azul Abda | User / Teacher |
| Verde | Student · ClassGroup · Enrollment |
| Âmbar | AttendanceSession / Record |
| Roxo | Assessment |
| Ciano / rosa | Notice · MessageJob · StudentDocument · CalendarBreak |
| Cinza | AuditLog |

## Referências

| Doc | Conteúdo |
|-----|----------|
| [`01-stack-e-decisoes.md`](01-stack-e-decisoes.md) | Stack e ADRs |
| [`10-aws-deploy.md`](10-aws-deploy.md) | Deploy AWS detalhado |
| [`ADR-005`](../adr/ADR-005-aws-deployment.md) | Decisão de baixo custo |
| [`12-ux-onda-chamada-matricula-avaliacao-alunos.md`](12-ux-onda-chamada-matricula-avaliacao-alunos.md) | UX Chamada / Matrículas / Avaliação / Alunos |
