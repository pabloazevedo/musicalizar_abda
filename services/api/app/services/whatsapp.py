import logging
import uuid
from abc import ABC, abstractmethod
from datetime import UTC, datetime, timedelta

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import MessageJob, MessageJobStatus

logger = logging.getLogger(__name__)

MAX_ATTEMPTS = 5
BACKOFF_MS = [60_000, 300_000, 1_800_000, 7_200_000, 7_200_000]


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


class CloudWhatsAppGateway(WhatsAppGateway):
    def send(self, to_phone_e164: str, text: str) -> dict:
        raise RuntimeError("Cloud WhatsApp gateway not configured")


def get_gateway() -> WhatsAppGateway:
    mode = get_settings().whatsapp_gateway.lower()
    if mode == "cloud":
        return CloudWhatsAppGateway()
    return FakeWhatsAppGateway()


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
    job = db.get(MessageJob, job_id)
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
        failed = attempts >= MAX_ATTEMPTS
        delay = BACKOFF_MS[min(attempts - 1, len(BACKOFF_MS) - 1)]
        job.status = MessageJobStatus.FAILED if failed else MessageJobStatus.PENDING
        job.attempts = attempts
        job.last_error = message
        job.next_attempt_at = datetime.now(UTC) + timedelta(milliseconds=delay)
        logger.warning("Job %s failed attempt %s: %s", job_id, attempts, message)
    db.commit()
