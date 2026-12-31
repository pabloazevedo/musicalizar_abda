import logging
import uuid
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta

import httpx
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.models import MessageJob, MessageJobStatus

logger = logging.getLogger(__name__)

MAX_ATTEMPTS = 5
BACKOFF_MS = [60_000, 300_000, 1_800_000, 7_200_000, 7_200_000]
GRAPH_URL = "https://graph.facebook.com"
DEFAULT_API_VERSION = "v27.0"
TIMEOUT_SECONDS = 15


class WhatsAppGateway(ABC):
    @abstractmethod
    def send(self, to_phone_e164: str, text: str) -> dict:
        raise NotImplementedError


class FakeWhatsAppGateway(WhatsAppGateway):
    def __init__(self) -> None:
        self.sent: list[dict] = []

    def send(self, to_phone_e164: str, text: str) -> dict:
        msg_id = f"fake-{uuid.uuid4()}"
        self.sent.append({"to": to_phone_e164, "text": text, "id": msg_id})
        return {"providerMessageId": msg_id}


class WhatsAppError(Exception):
    """Falha do provedor com mensagem segura para exibir na tela."""

    def __init__(self, message: str, *, retryable: bool = True) -> None:
        super().__init__(message)
        self.retryable = retryable


# código Meta -> (mensagem, vale tentar de novo)
META_ERRORS: dict[int, tuple[str, bool]] = {
    0: ("Token de acesso inválido ou expirado", False),
    190: ("Token de acesso inválido ou expirado", False),
    10: ("O token não tem permissão para enviar mensagens por este número", False),
    200: ("O token não tem permissão para enviar mensagens por este número", False),
    100: ("Parâmetro inválido: confira o ID do número e o modelo de mensagem", False),
    4: ("Limite de chamadas da API atingido", True),
    80007: ("Limite de chamadas da conta atingido", True),
    130429: ("Limite de envios por segundo atingido", True),
    131056: ("Muitas mensagens para o mesmo destinatário", True),
    131000: ("Erro temporário na Meta", True),
    131016: ("Serviço da Meta indisponível", True),
    133004: ("Serviço da Meta indisponível", True),
    131026: ("Número sem WhatsApp ou indisponível para receber a mensagem", False),
    131030: ("Número fora da lista de destinatários de teste da Meta", False),
    131031: ("Conta do WhatsApp Business bloqueada pela Meta", False),
    131042: ("Problema na forma de pagamento da conta na Meta", False),
    131047: ("Fora da janela de 24h: use um modelo aprovado pela Meta", False),
    131048: ("Envio limitado pela Meta por suspeita de spam", False),
    132000: ("O número de variáveis não corresponde ao modelo aprovado", False),
    132001: ("Modelo de mensagem não encontrado neste idioma", False),
    132005: ("Mensagem longa demais para o modelo", False),
    132007: ("Conteúdo viola as políticas do modelo", False),
    132012: ("Formato das variáveis incompatível com o modelo", False),
    132015: ("Modelo pausado pela Meta", False),
    132016: ("Modelo desativado pela Meta", False),
    133010: ("Número remetente ainda não registrado na Cloud API", False),
}

# Substituído nos testes por httpx.MockTransport.
http_transport: httpx.BaseTransport | None = None


@dataclass(frozen=True)
class CloudConfig:
    phone_number_id: str
    access_token: str = field(repr=False)
    api_version: str = DEFAULT_API_VERSION
    message_format: str = "template"
    template_name: str | None = None
    template_language: str = "pt_BR"
    template_params: int = 2


def template_param(value: str) -> str:
    """A Meta recusa quebras de linha, tabulações e espaços longos em variáveis."""
    lines = [" ".join(line.split()) for line in value.splitlines()]
    return " | ".join(line for line in lines if line) or "-"


def split_notice(text: str) -> tuple[str, str]:
    title, sep, body = text.partition("\n\n")
    return (title, body) if sep else ("Aviso", text)


class CloudWhatsAppGateway(WhatsAppGateway):
    def __init__(self, config: CloudConfig) -> None:
        self.config = config

    def _request(self, method: str, path: str = "", **kwargs) -> dict:
        cfg = self.config
        url = f"{GRAPH_URL}/{cfg.api_version}/{cfg.phone_number_id}{path}"
        try:
            with httpx.Client(timeout=TIMEOUT_SECONDS, transport=http_transport) as client:
                res = client.request(
                    method, url, headers={"Authorization": f"Bearer {cfg.access_token}"}, **kwargs
                )
        except httpx.TimeoutException as exc:
            raise WhatsAppError("A Meta demorou demais para responder") from exc
        except httpx.HTTPError as exc:
            raise WhatsAppError("Não foi possível conectar à API da Meta") from exc

        try:
            body = res.json()
        except ValueError:
            body = {}
        if not isinstance(body, dict):
            body = {}
        if res.is_success:
            return body
        raise self._error(res.status_code, body.get("error"))

    def _error(self, status: int, error: object) -> WhatsAppError:
        error = error if isinstance(error, dict) else {}
        code = error.get("code")
        retryable = status >= 500 or status == 429
        if isinstance(code, int) and code in META_ERRORS:
            message, retryable = META_ERRORS[code]
            return WhatsAppError(f"{message} (código {code})", retryable=retryable)
        detail = str(error.get("message") or f"HTTP {status}")
        detail = detail.replace(self.config.access_token, "***")[:300]
        suffix = f" (código {code})" if isinstance(code, int) else ""
        return WhatsAppError(f"A Meta recusou a requisição: {detail}{suffix}", retryable=retryable)

    def check(self) -> dict:
        body = self._request("GET", params={"fields": "display_phone_number,verified_name,quality_rating"})
        return {
            "displayPhoneNumber": body.get("display_phone_number"),
            "verifiedName": body.get("verified_name"),
            "qualityRating": body.get("quality_rating"),
        }

    def build_payload(self, to_phone_e164: str, text: str) -> dict:
        cfg = self.config
        payload: dict = {
            "messaging_product": "whatsapp",
            "recipient_type": "individual",
            "to": to_phone_e164.lstrip("+"),
        }
        if cfg.message_format == "text":
            return {**payload, "type": "text", "text": {"preview_url": False, "body": text}}

        template: dict = {"name": cfg.template_name, "language": {"code": cfg.template_language}}
        title, body = split_notice(text)
        values = {0: [], 1: [f"{title}: {body}"], 2: [title, body]}[cfg.template_params]
        if values:
            template["components"] = [
                {"type": "body", "parameters": [{"type": "text", "text": template_param(v)} for v in values]}
            ]
        return {**payload, "type": "template", "template": template}

    def send(self, to_phone_e164: str, text: str) -> dict:
        body = self._request("POST", "/messages", json=self.build_payload(to_phone_e164, text))
        try:
            return {"providerMessageId": body["messages"][0]["id"]}
        except (KeyError, IndexError, TypeError) as exc:
            # A Meta aceitou a chamada; repetir poderia duplicar a mensagem.
            raise WhatsAppError("Resposta inesperada da Meta", retryable=False) from exc


def create_skipped_or_pending(
    db: Session,
    *,
    notice_id: uuid.UUID,
    to_phone_e164: str,
    text: str,
    skip: bool,
) -> MessageJob:
    job = MessageJob(
        notice_id=notice_id,
        to_phone_e164=to_phone_e164,
        payload={"text": text},
        status=MessageJobStatus.SKIPPED if skip else MessageJobStatus.PENDING,
    )
    db.add(job)
    db.flush()
    return job


def process_batch(db: Session, gateway: WhatsAppGateway, limit: int = 20) -> int:
    rows = db.execute(
        text(
            """
            SELECT id FROM message_jobs
            WHERE status = 'PENDING'::"MessageJobStatus"
              AND next_attempt_at <= NOW()
            ORDER BY next_attempt_at ASC
            FOR UPDATE SKIP LOCKED
            LIMIT :limit
            """
        ),
        {"limit": limit},
    ).fetchall()

    processed = 0
    for (job_id,) in rows:
        process_one(db, gateway, job_id)
        processed += 1
    return processed


def process_one(db: Session, gateway: WhatsAppGateway, job_id: uuid.UUID) -> None:
    # O commit de cada job solta os locks do lote; retoma o lock e relê o estado.
    job = db.get(MessageJob, job_id, with_for_update={"skip_locked": True}, populate_existing=True)
    if not job or job.status != MessageJobStatus.PENDING:
        return

    job.status = MessageJobStatus.SENDING
    db.flush()

    text_body = (job.payload or {}).get("text", "")
    try:
        result = gateway.send(job.to_phone_e164, text_body)
        job.status = MessageJobStatus.SENT
        job.provider_message_id = result.get("providerMessageId")
        job.attempts = job.attempts + 1
        job.last_error = None
    except Exception as err:  # noqa: BLE001
        attempts = job.attempts + 1
        message = str(err)
        failed = attempts >= MAX_ATTEMPTS or (isinstance(err, WhatsAppError) and not err.retryable)
        delay = BACKOFF_MS[min(attempts - 1, len(BACKOFF_MS) - 1)]
        job.status = MessageJobStatus.FAILED if failed else MessageJobStatus.PENDING
        job.attempts = attempts
        job.last_error = message
        job.next_attempt_at = datetime.now(UTC) + timedelta(milliseconds=delay)
        logger.warning("Job %s failed attempt %s: %s", job_id, attempts, message)
    db.commit()
