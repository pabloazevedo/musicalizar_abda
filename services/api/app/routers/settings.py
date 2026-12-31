"""Configurações do sistema: conexão com o WhatsApp usada nos avisos."""

from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, SecretStr, field_validator
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.br_validators import is_valid_brazilian_mobile_e164
from app.core.deps import require_staff
from app.core.rate_limit import LoginThrottle
from app.core.rbac import AuthUser
from app.core.secrets_box import encrypt_secret
from app.db.session import get_db
from app.models import MessageJob, MessageJobStatus, User, WhatsAppSettings
from app.services.audit import write_audit
from app.services.whatsapp import DEFAULT_API_VERSION, CloudWhatsAppGateway, WhatsAppError
from app.services.whatsapp_settings import (
    API_VERSION_RE,
    PHONE_NUMBER_ID_RE,
    SETTINGS_ID,
    EffectiveSettings,
    load_settings,
)

router = APIRouter(prefix="/settings", tags=["settings"])

Db = Annotated[Session, Depends(get_db)]
Staff = Annotated[AuthUser, Depends(require_staff)]

TEST_TEXT = "Teste de conexão\n\nEsta é uma mensagem de teste do Musicalizar - Instituto Abda."
DISCARD_REASON = "Descartada: estava na fila em modo simulação"
QUALITY_LABELS = {"GREEN": "alta", "YELLOW": "média", "RED": "baixa"}

# Cada teste real pode gerar custo na Meta.
whatsapp_test_throttle = LoginThrottle(max_per_account=10, max_per_ip=30, window_seconds=600)

FIELDS = {
    "provider": "provider",
    "sendingEnabled": "sending_enabled",
    "phoneNumberId": "phone_number_id",
    "apiVersion": "api_version",
    "messageFormat": "message_format",
    "templateName": "template_name",
    "templateLanguage": "template_language",
    "templateParams": "template_params",
}
CONNECTION_FIELDS = {"phoneNumberId", "apiVersion", "accessToken"}


class WhatsAppSettingsIn(BaseModel):
    provider: Literal["fake", "cloud"]
    sendingEnabled: bool = True
    phoneNumberId: str | None = None
    apiVersion: str = DEFAULT_API_VERSION
    # Ausente ou vazio mantém o token salvo.
    accessToken: SecretStr | None = None
    messageFormat: Literal["template", "text"] = "template"
    templateName: str | None = None
    templateLanguage: str = Field(default="pt_BR", pattern=r"^[a-z]{2,3}(_[A-Z]{2})?$")
    templateParams: Literal[0, 1, 2] = 2

    @field_validator("phoneNumberId", "templateName", mode="before")
    @classmethod
    def _blank_to_none(cls, v):
        return (v.strip() or None) if isinstance(v, str) else v

    @field_validator("phoneNumberId")
    @classmethod
    def _phone_id(cls, v: str | None) -> str | None:
        if v is not None and not PHONE_NUMBER_ID_RE.fullmatch(v):
            raise ValueError("Use apenas números (ID do número na Meta)")
        return v

    @field_validator("apiVersion")
    @classmethod
    def _version(cls, v: str) -> str:
        if not API_VERSION_RE.fullmatch(v):
            raise ValueError("Use o formato v27.0")
        return v

    @field_validator("templateName")
    @classmethod
    def _template(cls, v: str | None) -> str | None:
        if v is not None and (len(v) > 512 or not all(c in "abcdefghijklmnopqrstuvwxyz0123456789_" for c in v)):
            raise ValueError("Use apenas letras minúsculas, números e _")
        return v


class TestMessageIn(BaseModel):
    phoneE164: str

    @field_validator("phoneE164")
    @classmethod
    def _phone(cls, v: str) -> str:
        if not is_valid_brazilian_mobile_e164(v):
            raise ValueError("Informe um celular válido com DDD")
        return v


def _invalid(field: str, message: str) -> HTTPException:
    return HTTPException(
        status_code=422,
        detail={
            "code": "VALIDATION_ERROR",
            "message": message,
            "details": [{"loc": ["body", field], "msg": message}],
        },
    )


def _iso(value: datetime | None) -> str | None:
    return value.isoformat() if value else None


def _queue_summary(db: Session) -> dict:
    since = datetime.now(UTC) - timedelta(days=7)
    pending = db.scalar(
        select(func.count()).select_from(MessageJob).where(MessageJob.status == MessageJobStatus.PENDING)
    )
    recent = dict(
        db.execute(
            select(MessageJob.status, func.count())
            .where(
                MessageJob.updated_at >= since,
                MessageJob.status.in_([MessageJobStatus.SENT, MessageJobStatus.FAILED]),
            )
            .group_by(MessageJob.status)
        ).all()
    )
    last_error = db.execute(
        select(MessageJob.last_error, MessageJob.updated_at)
        .where(
            MessageJob.updated_at >= since,
            MessageJob.last_error.is_not(None),
            MessageJob.status.in_([MessageJobStatus.FAILED, MessageJobStatus.PENDING]),
        )
        .order_by(MessageJob.updated_at.desc())
        .limit(1)
    ).first()
    return {
        "pending": pending or 0,
        "sentLast7Days": recent.get(MessageJobStatus.SENT, 0),
        "failedLast7Days": recent.get(MessageJobStatus.FAILED, 0),
        "lastError": {"message": last_error[0], "at": _iso(last_error[1])} if last_error else None,
    }


def _public(db: Session, cfg: EffectiveSettings) -> dict:
    row = cfg.row
    author = db.get(User, row.updated_by_user_id) if row and row.updated_by_user_id else None
    return {
        **{key: getattr(cfg, attr) for key, attr in FIELDS.items()},
        "hasAccessToken": bool(cfg.access_token),
        "accessTokenHint": cfg.access_token[-4:] if cfg.access_token else None,
        "tokenUnreadable": cfg.token_unreadable,
        "source": cfg.source,
        "lastCheck": (
            {"at": _iso(row.last_check_at), "ok": row.last_check_ok, "detail": row.last_check_detail}
            if row and row.last_check_at
            else None
        ),
        "updatedAt": _iso(cfg.updated_at),
        "updatedBy": author.display_name if author else None,
        "queue": _queue_summary(db),
    }


def _ensure_row(db: Session, cfg: EffectiveSettings) -> WhatsAppSettings:
    if cfg.row is not None:
        return cfg.row
    row = WhatsAppSettings(id=SETTINGS_ID, **{attr: getattr(cfg, attr) for attr in FIELDS.values()})
    _store_token(row, cfg.access_token)
    db.add(row)
    cfg.row = row
    return row


def _store_token(row: WhatsAppSettings, token: str | None) -> None:
    row.access_token_encrypted = encrypt_secret(token) if token else None


def _clear_check(row: WhatsAppSettings) -> None:
    row.last_check_at = row.last_check_ok = row.last_check_detail = None


def _touch(row: WhatsAppSettings, user: AuthUser) -> None:
    row.updated_by_user_id = UUID(user.user_id)
    row.updated_at = datetime.now(UTC)


def _audit(db: Session, user: AuthUser, action: str, meta: dict) -> None:
    write_audit(db, actor_user_id=user.user_id, action=action, entity_type="whatsapp_settings", meta=meta)


def _new_token(dto: WhatsAppSettingsIn) -> str | None:
    token = dto.accessToken.get_secret_value().strip() if dto.accessToken else ""
    if not token:
        return None
    if not 20 <= len(token) <= 2048 or not all(33 <= ord(c) <= 126 for c in token):
        raise _invalid("accessToken", "Token inválido: cole o valor completo, sem espaços")
    return token


def _cloud_gateway(cfg: EffectiveSettings) -> CloudWhatsAppGateway:
    if cfg.token_unreadable:
        raise HTTPException(
            status_code=409,
            detail={"code": "TOKEN_UNREADABLE", "message": "Informe o token de acesso novamente"},
        )
    config = cfg.cloud_config()
    if config is None:
        raise HTTPException(
            status_code=409,
            detail={"code": "WHATSAPP_NOT_CONFIGURED", "message": "Salve o ID do número e o token antes de testar"},
        )
    return CloudWhatsAppGateway(config)


def _throttle(user: AuthUser) -> None:
    wait = whatsapp_test_throttle.retry_after(user.user_id, "whatsapp-test")
    if wait:
        raise HTTPException(
            status_code=429,
            detail={"code": "TOO_MANY_REQUESTS", "message": "Muitos testes seguidos. Aguarde alguns minutos."},
            headers={"Retry-After": str(wait)},
        )
    whatsapp_test_throttle.record_failure(user.user_id, "whatsapp-test")


@router.get("/whatsapp")
def get_whatsapp_settings(db: Db, _: Staff):
    return {"data": _public(db, load_settings(db))}


@router.put("/whatsapp")
def save_whatsapp_settings(dto: WhatsAppSettingsIn, db: Db, user: Staff):
    cfg = load_settings(db)
    token = _new_token(dto)

    if dto.provider == "cloud":
        if not dto.phoneNumberId:
            raise _invalid("phoneNumberId", "Informe o ID do número")
        if not (token or cfg.access_token):
            raise _invalid("accessToken", "Informe o token de acesso")
        if dto.messageFormat == "template" and not dto.templateName:
            raise _invalid("templateName", "Informe o nome do modelo aprovado")

    changed = [key for key, attr in FIELDS.items() if getattr(dto, key) != getattr(cfg, attr)]
    if token and token != cfg.access_token:
        changed.append("accessToken")
    if not changed and cfg.row is not None:
        return {"data": _public(db, cfg)}

    before = {"provider": cfg.provider, "sendingEnabled": cfg.sending_enabled}
    row = _ensure_row(db, cfg)
    for key, attr in FIELDS.items():
        setattr(row, attr, getattr(dto, key))
    if token:
        _store_token(row, token)
    if CONNECTION_FIELDS & set(changed):
        _clear_check(row)
    _touch(row, user)

    discarded = 0
    if before["provider"] != "cloud" and dto.provider == "cloud":
        # Avisos criados em simulação nunca viram mensagens reais.
        discarded = db.execute(
            update(MessageJob)
            .where(MessageJob.status == MessageJobStatus.PENDING)
            .values(status=MessageJobStatus.SKIPPED, last_error=DISCARD_REASON)
        ).rowcount

    _audit(
        db,
        user,
        "settings.whatsapp.update",
        {
            "changedFields": changed,
            "before": before,
            "after": {"provider": dto.provider, "sendingEnabled": dto.sendingEnabled},
            "discardedJobs": discarded,
        },
    )
    db.commit()
    return {"data": _public(db, load_settings(db))}


@router.delete("/whatsapp/token")
def remove_whatsapp_token(db: Db, user: Staff):
    cfg = load_settings(db)
    row = _ensure_row(db, cfg)
    _store_token(row, None)
    _clear_check(row)
    row.provider = "fake"
    _touch(row, user)
    _audit(db, user, "settings.whatsapp.remove_token", {"before": {"provider": cfg.provider}})
    db.commit()
    return {"data": _public(db, load_settings(db))}


@router.post("/whatsapp/check")
def check_whatsapp_connection(db: Db, user: Staff):
    cfg = load_settings(db)
    gateway = _cloud_gateway(cfg)
    _throttle(user)
    try:
        info = gateway.check()
        ok = True
        parts = [p for p in (info["verifiedName"], info["displayPhoneNumber"]) if p]
        quality = QUALITY_LABELS.get(info["qualityRating"] or "")
        if quality:
            parts.append(f"qualidade {quality}")
        detail = " · ".join(parts) or "Conexão confirmada pela Meta"
    except WhatsAppError as err:
        ok, detail = False, str(err)

    row = _ensure_row(db, cfg)
    row.last_check_at, row.last_check_ok, row.last_check_detail = datetime.now(UTC), ok, detail
    _audit(db, user, "settings.whatsapp.check", {"ok": ok})
    db.commit()
    return {"data": _public(db, load_settings(db))}


@router.post("/whatsapp/test-message")
def send_whatsapp_test(dto: TestMessageIn, db: Db, user: Staff):
    cfg = load_settings(db)
    gateway = _cloud_gateway(cfg)
    if cfg.message_format == "template" and not cfg.template_name:
        raise _invalid("templateName", "Salve o nome do modelo antes de enviar um teste")
    _throttle(user)
    try:
        gateway.send(dto.phoneE164, TEST_TEXT)
        ok, detail = True, "A Meta aceitou a mensagem. Confira o WhatsApp informado."
    except WhatsAppError as err:
        ok, detail = False, str(err)
    _audit(db, user, "settings.whatsapp.test_message", {"ok": ok, "phoneSuffix": dto.phoneE164[-4:]})
    db.commit()
    return {"data": {"ok": ok, "detail": detail}}
