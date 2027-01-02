# 10. Deploy AWS — baixo custo (detalhado)

Baseado em: `infra/aws/cloudformation/low-cost.yml`, `scripts/aws-deploy.sh`, `scripts/aws-host-bootstrap.sh`, `scripts/aws-smoke.sh`, `docker/docker-compose.aws.yml`, [ADR-005](../adr/ADR-005-aws-deployment.md).

Diagrama runtime complementar: [`11-arquitetura-visual.md`](11-arquitetura-visual.md).

## Estado observado (conta atual)

Consulta em **2026-03-16** (`sa-east-1`, `us-east-1`, `us-east-2`): **nenhuma stack** `musicalizar-abda` ativa e nenhuma EC2 com tag `Project=musicalizar-abda`.  
Ou a stack foi removida (`aws-deploy.sh delete` mantém o bucket S3 por `DeletionPolicy: Retain`), ou o último exercício de deploy não permaneceu nesta conta/região. A documentação abaixo descreve a **implantação canônica** dos scripts (último desenho de deploy no repositório).

Para recriar:

```bash
export AWS_REGION=sa-east-1
export KEY_NAME=<seu-keypair>
./scripts/aws-deploy.sh create
export SSH_KEY=/caminho/chave.pem
./scripts/aws-deploy.sh bootstrap
./scripts/aws-smoke.sh
```

---

## Diagrama de implantação

```mermaid
%%{init: {'theme':'base'}}%%
flowchart TB
  subgraph Ops["💻 Operador"]
    CLI["aws-deploy.sh<br/>create / bootstrap / status"]
    SMOKE["aws-smoke.sh"]
  end

  subgraph CFN["📦 CloudFormation · STACK_NAME"]
    SG["SecurityGroup<br/>22 / 80 / 443"]
    EC2N["EC2 Instance<br/>t4g.small · AL2023 ARM"]
    EIP["Elastic IP + Association"]
    S3B["S3 UploadsBucket<br/>Retain · AES256"]
    ROLE["IAM Role + InstanceProfile<br/>SSM + S3 objects"]
    EBS["EBS gp3 ~30 GiB<br/>encrypted"]
  end

  subgraph Host["EC2 · /opt/musicalizar/app"]
    ENV[".env.aws"]
    subgraph Compose["docker-compose.aws.yml"]
      WEB["web :80"]
      API["api :3000"]
      WRK["worker"]
      DB[("db Postgres")]
    end
  end

  CLI -->|"create-stack"| CFN
  CLI -->|"scp + SSH"| Host
  ROLE -.-> EC2N
  EIP --> EC2N
  SG --> EC2N
  EBS --> EC2N
  EC2N --> Compose
  API -->|"STORAGE_BACKEND=s3"| S3B
  SMOKE -->|"GET / e /api/v1/version"| EIP

  classDef ops fill:#BBDEFB,stroke:#1565C0,color:#0D47A1
  classDef cfn fill:#FFE0B2,stroke:#EF6C00,color:#E65100
  classDef host fill:#C8E6C9,stroke:#2E7D32,color:#1B5E20
  classDef data fill:#E1BEE7,stroke:#7B1FA2,color:#4A148C

  class CLI,SMOKE ops
  class SG,EC2N,EIP,ROLE,EBS cfn
  class ENV,WEB,API,WRK host
  class S3B,DB data

  style Ops fill:#E3F2FD,stroke:#1976D2
  style CFN fill:#FFF3E0,stroke:#FB8C00
  style Host fill:#E8F5E9,stroke:#43A047
  style Compose fill:#F1F8E9,stroke:#7CB342
```

**Fora do escopo v1:** ALB, NAT Gateway, RDS, ECS/EKS, CloudFront e AWS WAF. HTTPS: Certbot no host ou Cloudflare na frente do EIP (ADR-005) — porta 443 já liberada no SG.

---

## Topologia (resumo)

```
Internet ──► Elastic IP ──► EC2 (Docker Compose)
                              ├── web   :80  (nginx → proxy /api/)
                              ├── api   :3000
                              ├── worker
                              └── db    Postgres (volume Docker em EBS)
                         S3 ◄── documentos assinados (api + instance role)
```

---

## Pré-requisitos

- AWS CLI autenticado
- Par de chaves EC2 (`KeyName`) na região
- Bootstrap completo: `SSH_KEY=/path/to/key.pem` (sem isso o script aborta após aviso SSM placeholder)
- Capability `CAPABILITY_NAMED_IAM` (role + instance profile)

---

## Recursos CloudFormation (`low-cost.yml`)

| Recurso | Tipo | Função |
|---------|------|--------|
| `UploadsBucket` | `AWS::S3::Bucket` | SSE AES256; block public; lifecycle abort multipart 7d; **DeletionPolicy / UpdateReplacePolicy: Retain** |
| `InstanceRole` | `AWS::IAM::Role` | Managed `AmazonSSMManagedInstanceCore` + policy inline `UploadsS3` (`s3:GetObject`, `PutObject`, `DeleteObject`, `ListBucket` no bucket) |
| `InstanceProfile` | `AWS::IAM::InstanceProfile` | Anexa a role à EC2 |
| `SecurityGroup` | `AWS::EC2::SecurityGroup` | Ingress TCP **22** (`AllowedSshCidr`), **80** e **443** (`0.0.0.0/0`) |
| `Instance` | `AWS::EC2::Instance` | AMI AL2023 (ARM se `t4g.*`); EBS gp3 20 GB, tags do projeto no disco, **DeleteOnTermination: true**; IMDSv2 (`HttpTokens: required`, **HttpPutResponseHopLimit: 2** para containers Docker) |
| `ElasticIP` + `EIPAssociation` | EIP VPC | IP estável. IPv4 público é cobrado por hora, associado ou não |

### UserData

Instala Docker + binário `docker-compose`, cria `/opt/musicalizar/aws.env` com região/bucket/`STORAGE_BACKEND=s3`. O código da app sobe no **bootstrap**, não no UserData.

### Outputs

| Output | Uso |
|--------|-----|
| `PublicIP` | EIP — URL e smoke |
| `InstanceId` | SSM / status |
| `UploadsBucketName` | argumento do bootstrap |
| `AppUrlHttp` | `http://<EIP>` |
| `SshHint` | `ssh -i <key.pem> ec2-user@<EIP>` |

### Parâmetros

| Parâmetro | Default | Via script |
|-----------|---------|------------|
| `KeyName` | (obrigatório) | `KEY_NAME` |
| `InstanceType` | `t4g.small` | `INSTANCE_TYPE` (`t4g.micro\|small\|medium`, `t3.small`) |
| `VolumeSizeGiB` | `20` | só no template |
| `AllowedSshCidr` | `0.0.0.0/0` | `ALLOWED_SSH_CIDR` |
| `ProjectName` | `musicalizar-abda` | tags |

---

## Comandos (`aws-deploy.sh`)

```bash
export AWS_REGION=sa-east-1
export KEY_NAME=sua-chave-ec2
export SSH_KEY=/path/to/key.pem

./scripts/aws-deploy.sh create      # stack EC2+EIP+S3+IAM
./scripts/aws-deploy.sh bootstrap   # tar + scp + compose up --build
./scripts/aws-smoke.sh
./scripts/aws-deploy.sh status
./scripts/aws-deploy.sh outputs
./scripts/aws-deploy.sh update
./scripts/aws-deploy.sh delete      # stack + discos/IPs órfãos; bucket S3 Retain
```

### Variáveis de ambiente

| Variável | Default | Uso |
|----------|---------|-----|
| `AWS_REGION` | `sa-east-1` | Região |
| `STACK_NAME` | `musicalizar-abda` | Nome CFN |
| `KEY_NAME` | — | Key pair (create/update) |
| `INSTANCE_TYPE` | `t4g.small` | Tipo EC2 |
| `ALLOWED_SSH_CIDR` | (CFN default) | Restringe SSH |
| `SSH_KEY` | — | PEM scp/ssh no bootstrap |
| `JWT_ACCESS_SECRET` | gerado | Auth API |
| `POSTGRES_PASSWORD` | gerado | DB |
| `RUN_SEED` | `true` | Seed no 1º bootstrap; host passa a `false` depois |
| `SEED_ACCOUNT_PASSWORD` | gerado (20 caracteres) | Senha inicial de todas as contas da seed; exibida uma vez no fim do bootstrap e apagada do host |
| `REPO_URL` | — | Citado no usage; bootstrap atual usa **tar local**, não clone |
| `APP_URL` | — | Override base do `aws-smoke.sh` |

---

## Bootstrap (`aws-host-bootstrap.sh`)

Com `SSH_KEY`:

1. Lê outputs `PublicIP`, `InstanceId`, `UploadsBucketName`
2. Gera JWT, senha Postgres e senha inicial da seed se omitidos
3. Empacota repo (`tar`; exclui `.git`, `node_modules`, `__pycache__`, `.venv`, `apps/web/dist`)
4. `scp` tarball + script → `ec2-user@EIP`
5. `sudo bash aws-host-bootstrap.sh <bucket> <region> <jwt> <pgpass> <seed> <senha-seed>`

No host: extrai em `/opt/musicalizar/app`, escreve `.env.aws` (modo 600), `docker compose -f docker/docker-compose.aws.yml --env-file .env.aws up -d --build`. Se seed=true, espera a API responder, troca para `RUN_SEED=false`, apaga `SEED_ACCOUNT_PASSWORD` do `.env.aws` e recria o container da API sem ela.

A API roda com `APP_ENV=production`: recusa `JWT_ACCESS_SECRET` padrão ou com menos de 32 caracteres, desliga `/docs` e a seed não aceita as senhas de demonstração.

### `.env.aws` (gerado)

```
AWS_REGION=…
S3_UPLOADS_BUCKET=…
STORAGE_BACKEND=s3
POSTGRES_USER=musicalizar
POSTGRES_PASSWORD=…
POSTGRES_DB=musicalizar
JWT_ACCESS_SECRET=…
WHATSAPP_GATEWAY=fake
RUN_SEED=true|false
APP_VERSION=…   # de VERSION
```

Opcional (Onda 3): para assinar os PDFs de prestação de contas (PAdES), acrescente as linhas abaixo ao `.env.aws` no host e rode `up -d` de novo. O certificado deve ser o e-CNPJ A1 da ONG em base64, de preferência lido do SSM Parameter Store e nunca versionado.

```
PDF_SIGNING_P12_B64=…
PDF_SIGNING_P12_PASSWORD=…
RETENTION_YEARS=10
```

---

## Compose AWS (`docker-compose.aws.yml`)

Só a porta **80** publicada.

| Serviço | Função | Env / notas |
|---------|--------|-------------|
| `db` | Postgres 16 Alpine | `POSTGRES_*`; volume `pgdata` |
| `api` | FastAPI | `DATABASE_URL`, `JWT_ACCESS_SECRET`, `STORAGE_BACKEND=s3`, `S3_UPLOADS_BUCKET`, `AWS_REGION`, `WHATSAPP_GATEWAY`, `RUN_SEED`, `UPLOADS_DIR`, opcionais `PDF_SIGNING_P12_B64`/`PDF_SIGNING_P12_PASSWORD`, `RETENTION_YEARS`, opcional `SETTINGS_ENCRYPTION_KEY` |
| `worker` | `python -m app.worker` | Mesmo DB/S3, `JWT_ACCESS_SECRET` e `SETTINGS_ENCRYPTION_KEY` (lê o token do WhatsApp); `RUN_SEED=false` |
| `web` | nginx SPA | `VITE_APP_VERSION`; `80:80`; proxy `/api/` → `api:3000` |

Volumes: `pgdata`, `uploads` (cache local; canônico em S3 com `STORAGE_BACKEND=s3`).

---

## Smoke checks

`scripts/aws-smoke.sh`:

1. `APP_URL` ou `http://<PublicIP>` via CFN  
2. `GET /`  
3. `GET /api/v1/version` (fallback `/version`)

`status` também curl na home e no version.

---

## Segurança

- Restrinja `AllowedSshCidr` ao seu IP  
- Credenciais S3 via **instance role** + IMDSv2 (hop limit 2) — sem access key no `.env` para S3  
- `RUN_SEED=false` em produção após o primeiro bootstrap  
- HTTPS: Certbot ou Cloudflare (não provisionado no template)

---

## Custo (ordem de grandeza)

| Item | Nota |
|------|------|
| EC2 `t4g.small` | principal custo fixo enquanto a aplicação estiver no ar |
| EBS gp3 20 GB | cobrado enquanto o disco existir; o disco é apagado com a instância |
| IPv4 público / EIP | cobrado por hora em qualquer endereço público, inclusive ocioso |
| S3 | cents em volume ONG; bucket Retain após delete da stack |
| Evitar | NAT (~US$32+/mês), ALB (~US$16+/mês), CloudFront+WAF, RDS se couber no host |

Fatura de dez/2026 (conta `486907472776`, US$ 7,87): o Musicalizar não tinha CloudFront nem WAF no template. O WAF (US$ 4,34) veio de uma distribuição CloudFront criada fora da stack. O EC2 (US$ 2,48) foi só o disco gp3 de 30 GB que ficou `available` depois do delete, porque `DeleteOnTermination` era `false`. VPC (US$ 0,09) foi IPv4 público. Contorno: HTTPS com Certbot ou Cloudflare, sem WAF da AWS; `delete` agora também varre disco e IP com a tag `Project=musicalizar-abda`.

Alvo ADR-005: **dezenas de reais/mês** em `sa-east-1` com tráfego baixo.

---

## Backup e operação

1. Snapshot EBS semanal  
2. `pg_dump` periódico → S3  
3. Documentos já no S3 (sobrevivem recreate da EC2)  
4. Update de app: novo `bootstrap` (com `SSH_KEY`) ou SSH + `compose up -d --build` em `/opt/musicalizar/app`  
5. Infra (tipo/SG): `./scripts/aws-deploy.sh update`  
6. Scaling: vertical (`t4g.medium`) até justificar ALB/ECS (ADR-005)  
7. `delete` remove a stack e varre disco/IP órfãos do projeto; **limpar bucket S3 manualmente** se desejado. Antes de apagar a instância, faça snapshot ou `pg_dump` se o banco precisar ser guardado: o disco raiz não sobrevive mais ao terminate.

---

## Evolução

ALB + ECS Fargate Spot + RDS Single-AZ — **não** é o caminho inicial (ADR-005).
