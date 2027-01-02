#!/usr/bin/env bash
# Musicalizar - Abda — deploy AWS baixo custo (EC2 + Compose + S3)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TEMPLATE="$ROOT/infra/aws/cloudformation/low-cost.yml"
STACK_NAME="${STACK_NAME:-musicalizar-abda}"
PROJECT_TAG="${PROJECT_TAG:-musicalizar-abda}"
AWS_REGION="${AWS_REGION:-sa-east-1}"
INSTANCE_TYPE="${INSTANCE_TYPE:-t4g.small}"

usage() {
  cat <<EOF
Uso: $0 <create|update|bootstrap|status|outputs|delete>

  create      Cria stack CloudFormation (EC2+EIP+S3+IAM)
  update      Atualiza stack
  bootstrap   Copia app para o host e sobe docker-compose.aws.yml
  status      Status da stack + ping HTTP
  outputs     Imprime outputs CFN
  delete      Remove a stack e discos/IPs órfãos do projeto (bucket S3 é Retain)

Variáveis: AWS_REGION KEY_NAME STACK_NAME INSTANCE_TYPE ALLOWED_SSH_CIDR REPO_URL
EOF
}

require_aws() {
  command -v aws >/dev/null || { echo "AWS CLI obrigatório" >&2; exit 1; }
}

cfn_outputs() {
  aws cloudformation describe-stacks \
    --stack-name "$STACK_NAME" \
    --region "$AWS_REGION" \
    --query 'Stacks[0].Outputs' \
    --output table
}

output_value() {
  local key="$1"
  aws cloudformation describe-stacks \
    --stack-name "$STACK_NAME" \
    --region "$AWS_REGION" \
    --query "Stacks[0].Outputs[?OutputKey=='${key}'].OutputValue | [0]" \
    --output text
}

cmd_create() {
  require_aws
  if [[ -z "${KEY_NAME:-}" ]]; then
    echo "Defina KEY_NAME=<seu-keypair-ec2>" >&2
    exit 1
  fi
  local params=(
    "ParameterKey=KeyName,ParameterValue=${KEY_NAME}"
    "ParameterKey=InstanceType,ParameterValue=${INSTANCE_TYPE}"
  )
  if [[ -n "${ALLOWED_SSH_CIDR:-}" ]]; then
    params+=("ParameterKey=AllowedSshCidr,ParameterValue=${ALLOWED_SSH_CIDR}")
  fi

  echo "== create-stack ${STACK_NAME} (${AWS_REGION}) =="
  aws cloudformation create-stack \
    --stack-name "$STACK_NAME" \
    --region "$AWS_REGION" \
    --template-body "file://${TEMPLATE}" \
    --capabilities CAPABILITY_NAMED_IAM \
    --parameters "${params[@]}"

  aws cloudformation wait stack-create-complete \
    --stack-name "$STACK_NAME" \
    --region "$AWS_REGION"
  cfn_outputs
}

cmd_update() {
  require_aws
  if [[ -z "${KEY_NAME:-}" ]]; then
    echo "Defina KEY_NAME=<seu-keypair-ec2>" >&2
    exit 1
  fi
  local params=(
    "ParameterKey=KeyName,ParameterValue=${KEY_NAME}"
    "ParameterKey=InstanceType,ParameterValue=${INSTANCE_TYPE}"
  )
  if [[ -n "${ALLOWED_SSH_CIDR:-}" ]]; then
    params+=("ParameterKey=AllowedSshCidr,ParameterValue=${ALLOWED_SSH_CIDR}")
  fi
  echo "== update-stack ${STACK_NAME} =="
  aws cloudformation update-stack \
    --stack-name "$STACK_NAME" \
    --region "$AWS_REGION" \
    --template-body "file://${TEMPLATE}" \
    --capabilities CAPABILITY_NAMED_IAM \
    --parameters "${params[@]}" || true
  aws cloudformation wait stack-update-complete \
    --stack-name "$STACK_NAME" \
    --region "$AWS_REGION" || true
  cfn_outputs
}

cmd_bootstrap() {
  require_aws
  local ip instance_id bucket
  ip="$(output_value PublicIP)"
  instance_id="$(output_value InstanceId)"
  bucket="$(output_value UploadsBucketName)"
  if [[ -z "$ip" || "$ip" == "None" ]]; then
    echo "Stack sem PublicIP — rode create antes" >&2
    exit 1
  fi

  local jwt="${JWT_ACCESS_SECRET:-$(openssl rand -hex 32)}"
  local pgpass="${POSTGRES_PASSWORD:-$(openssl rand -hex 16)}"
  local seed_pass=""
  if [[ "${RUN_SEED:-true}" == "true" ]]; then
    seed_pass="${SEED_ACCOUNT_PASSWORD:-$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-20)}"
  fi

  echo "== empacotando código =="
  local archive
  archive="$(mktemp -t musicalizar-XXXXXX.tgz)"
  tar -C "$ROOT" \
    --exclude='.git' \
    --exclude='node_modules' \
    --exclude='**/__pycache__' \
    --exclude='.venv' \
    --exclude='apps/web/dist' \
    -czf "$archive" .

  echo "== enviando para ${ip} (${instance_id}) =="
  if [[ -n "${SSH_KEY:-}" ]]; then
    scp -o StrictHostKeyChecking=accept-new -i "$SSH_KEY" "$archive" "ec2-user@${ip}:/tmp/musicalizar.tgz"
    scp -o StrictHostKeyChecking=accept-new -i "$SSH_KEY" \
      "$ROOT/scripts/aws-host-bootstrap.sh" "ec2-user@${ip}:/tmp/aws-host-bootstrap.sh"
    ssh -o StrictHostKeyChecking=accept-new -i "$SSH_KEY" "ec2-user@${ip}" \
      "sudo bash /tmp/aws-host-bootstrap.sh '${bucket}' '${AWS_REGION}' '${jwt}' '${pgpass}' '${RUN_SEED:-true}' '${seed_pass}'"
  else
    echo "Sem SSH_KEY — use SSM SendCommand"
    aws ssm send-command \
      --region "$AWS_REGION" \
      --instance-ids "$instance_id" \
      --document-name AWS-RunShellScript \
      --parameters "commands=[
        \"curl -fsSL https://raw.githubusercontent.com/placeholder/skip || true\",
        \"echo 'Prefer SSH_KEY=./key.pem $0 bootstrap for full copy'\"
      ]" >/dev/null
    echo "Defina SSH_KEY=/path/to/key.pem e rode bootstrap de novo para copiar o código." >&2
    echo "IP: $ip  Bucket: $bucket" >&2
    rm -f "$archive"
    exit 1
  fi
  rm -f "$archive"
  echo "== app: http://${ip} =="
  echo "Guarde POSTGRES_PASSWORD / JWT (gerados se não definidos no ambiente)."
  if [[ -n "$seed_pass" && -z "${SEED_ACCOUNT_PASSWORD:-}" ]]; then
    echo "Senha inicial das contas da seed (coord, analista, professores) — exibida só agora:"
    echo "  ${seed_pass}"
    echo "Troque as senhas após o primeiro acesso; ela não fica gravada no servidor."
  fi
}

cmd_status() {
  require_aws
  aws cloudformation describe-stacks \
    --stack-name "$STACK_NAME" \
    --region "$AWS_REGION" \
    --query 'Stacks[0].StackStatus' \
    --output text
  local ip
  ip="$(output_value PublicIP || true)"
  if [[ -n "$ip" && "$ip" != "None" ]]; then
    curl -fsS -o /dev/null -w "HTTP %{http_code}\n" "http://${ip}/" || true
    curl -fsS "http://${ip}/api/v1/version" || curl -fsS "http://${ip}:3000/version" || true
    echo
  fi
}

sweep_project_leftovers() {
  local vol eip
  echo "== discos e IPs órfãos de ${PROJECT_TAG} =="
  while read -r vol; do
    [[ -z "$vol" || "$vol" == "None" ]] && continue
    echo "apagando volume $vol"
    aws ec2 delete-volume --region "$AWS_REGION" --volume-id "$vol"
  done < <(aws ec2 describe-volumes \
    --region "$AWS_REGION" \
    --filters "Name=tag:Project,Values=${PROJECT_TAG}" "Name=status,Values=available" \
    --query 'Volumes[].VolumeId' \
    --output text | tr '\t' '\n')

  while read -r eip; do
    [[ -z "$eip" || "$eip" == "None" ]] && continue
    echo "liberando IP $eip"
    aws ec2 release-address --region "$AWS_REGION" --allocation-id "$eip"
  done < <(aws ec2 describe-addresses \
    --region "$AWS_REGION" \
    --filters "Name=tag:Project,Values=${PROJECT_TAG}" \
    --query 'Addresses[?AssociationId==`null`].AllocationId' \
    --output text | tr '\t' '\n')
}

cmd_delete() {
  require_aws
  echo "== delete-stack ${STACK_NAME} (S3 Retain) =="
  if aws cloudformation describe-stacks --stack-name "$STACK_NAME" --region "$AWS_REGION" >/dev/null 2>&1; then
    aws cloudformation delete-stack --stack-name "$STACK_NAME" --region "$AWS_REGION"
    aws cloudformation wait stack-delete-complete --stack-name "$STACK_NAME" --region "$AWS_REGION"
  else
    echo "Stack ${STACK_NAME} já não existe."
  fi
  sweep_project_leftovers
}

main() {
  local cmd="${1:-}"
  case "$cmd" in
    create) cmd_create ;;
    update) cmd_update ;;
    bootstrap) cmd_bootstrap ;;
    status) cmd_status ;;
    outputs) require_aws; cfn_outputs ;;
    delete) cmd_delete ;;
    *) usage; exit 1 ;;
  esac
}

main "$@"
