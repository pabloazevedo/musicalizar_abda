# ADR-005 — Implantação na AWS (baixo custo)

- **Status:** Aceito
- **Sistema:** Musicalizar - Abda
- **Data:** 2026-03-14

## Contexto

A aplicação já roda em Docker Compose. A implantação na AWS deve priorizar **baixo custo mensal** e operação simples (escola / instituto), sem pagar por NAT Gateway, ALB ou cluster ECS na v1.

## Decisão

| Camada | Escolha de baixo custo |
|--------|-------------------------|
| Compute | **1× EC2** (`t4g.small` ARM) com Docker Compose |
| Rede | VPC default ou stack mínima; **EIP** no host; **sem ALB / sem NAT** |
| Banco | **Postgres no mesmo host** (compose) — evita RDS (~US$15+/mês) |
| Documentos | **S3** (barato; sobrevive a recreate da EC2) |
| Segredos | SSM Parameter Store / env file no host (sem Secrets Manager pago além do necessário) |
| Imagens | Build no host **ou** ECR opcional; default: `git pull` + `docker compose build` |
| Região | **sa-east-1** |
| HTTPS | Certbot no host **ou** proxy Cloudflare (opcional) na frente do EIP. Sem CloudFront e sem AWS WAF |
| Disco | gp3 20 GB, apagado junto com a instância (`DeleteOnTermination: true`) |

Custo-alvo aproximado (ordem de grandeza, sa-east-1): EC2 t4g.small + EBS 20–30 GB + S3 + transferência baixa ≈ **dezenas de reais/mês**, sem ALB/NAT/RDS.

## Alternativas rejeitadas (por custo)

- **ECS Fargate + ALB + NAT + RDS**: operação “cloud-native”, mas NAT+ALB sozinhos já dominam o custo.
- **RDS Multi-AZ / db maior**: desnecessário na v1.
- **EKS**: overhead operacional e custo de control plane.

## Consequências

- Um único ponto de falha (1 EC2); backup = snapshot EBS + dump Postgres + S3.
- O disco raiz não fica para trás quando a stack é apagada. Guardar o banco exige snapshot ou dump antes do delete.
- IPv4 público é cobrado enquanto existir. CloudFront+WAF não entra no desenho de baixo custo.
- Scaling = vertical (instance type) até justificar ALB/ECS.
- Compose local e produção compartilham a mesma topologia de serviços.
