# 10. Deploy AWS — baixo custo

## Topologia (v1)

```
Internet ──► Elastic IP ──► EC2 t4g.small (Docker Compose)
                              ├── web   :80  (nginx)
                              ├── api   :3000
                              ├── worker
                              └── db    Postgres (volume EBS)
                         S3 ◄── documentos assinados (api)
```

Sem ALB, sem NAT Gateway, sem RDS, sem ECS.

## Pré-requisitos

- AWS CLI autenticado
- Par de chaves EC2 (`KeyName`) na região
- Docker local só se for buildar imagens fora do host (opcional)

## Deploy

```bash
export AWS_REGION=sa-east-1
export KEY_NAME=sua-chave-ec2

# Cria EC2 + SG + EIP + bucket S3 + role
./scripts/aws-deploy.sh create

# Instala Docker, clona/copia app, sobe compose (via SSM ou SSH)
./scripts/aws-deploy.sh bootstrap

# Smoke no IP público
./scripts/aws-smoke.sh
```

## Variáveis

| Variável | Default | Uso |
|----------|---------|-----|
| `AWS_REGION` | `sa-east-1` | Região |
| `STACK_NAME` | `musicalizar-abda` | CloudFormation |
| `KEY_NAME` | (obrigatório) | SSH |
| `INSTANCE_TYPE` | `t4g.small` | EC2 ARM |
| `REPO_URL` | (opcional) | git clone no bootstrap |
| `JWT_ACCESS_SECRET` | gerado | Auth API |

## Estimativa de custo (ordem de grandeza)

| Item | Nota |
|------|------|
| EC2 t4g.small | principal custo fixo |
| EBS gp3 ~30 GB | baixo |
| Elastic IP (associado) | sem cobrança extra enquanto em uso |
| S3 uploads | cents se volume baixo |
| Transferência | depende de tráfego |

Evitar: NAT (~US$32+/mês), ALB (~US$16+/mês), RDS se o volume couber no host.

## Backup mínimo

1. Snapshot EBS semanal  
2. `pg_dump` periódico para S3  
3. Documentos já no S3  

## Evolução (quando crescer)

ALB + ECS Fargate Spot + RDS Single-AZ — ver ADR-005 (alternativas). Não é o caminho inicial.
