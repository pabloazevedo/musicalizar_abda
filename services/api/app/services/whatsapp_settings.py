"""Configuração efetiva do WhatsApp: o que foi salvo na tela vale sobre as variáveis de ambiente."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import datetime

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.secrets_box import SecretUnreadableError, decrypt_secret
from app.models import WhatsAppSettings
from app.services.whatsapp import (
    DEFAULT_API_VERSION,
    CloudConfig,
    CloudWhatsAppGateway,
    FakeWhatsAppGateway,
    WhatsAppGateway,
    process_batch,
)

SETTINGS_ID = 1
API_VERSION_RE = re.compile(r"v[0-9]{2}\.0")
PHONE_NUMBER_ID_RE = re.compile(r"[0-9]{5,25}")


@dataclass
class EffectiveSettings:
    provider: str = "fake"
    sending_enabled: bool = True
    phone_number_id: str | None = None
    api_version: str = DEFAULT_API_VERSION
    access_token: str | None = field(default=None, repr=False)
    token_unreadable: bool = False
    message_format: str = "template"
    template_name: str | None = None
    template_language: str = "pt_BR"
    template_params: int = 2
    source: str = "default"
    row: WhatsAppSettings | None = field(default=None, repr=False)

    @property
    def updated_at(self) -> datetime | None:
        return self.row.updated_at if self.row else None

    def cloud_config(self) -> CloudConfig | None:
        """Credenciais da Cloud API, mesmo quando o envio ainda está em simulação."""
        if not self.phone_number_id or not self.access_token:
            return None
        return CloudConfig(
            phone_number_id=self.phone_number_id,
            access_token=self.access_token,
            api_version=self.api_version,
            message_format=self.message_format,
            template_name=self.template_name,
            template_language=self.template_language,
            template_params=self.template_params,
        )

    def can_send(self) -> bool:
        if self.provider != "cloud":
            return True
        return self.cloud_config() is not None and (self.message_format == "text" or bool(self.template_name))


def _from_env() -> EffectiveSettings:
    env = get_settings()
    version = env.whatsapp_cloud_api_version.strip()
    phone_id = env.whatsapp_cloud_phone_number_id.strip()
    token = env.whatsapp_cloud_token.strip()
    cloud = env.whatsapp_gateway.strip().lower() == "cloud"
    return EffectiveSettings(
        provider="cloud" if cloud else "fake",
        phone_number_id=phone_id if PHONE_NUMBER_ID_RE.fullmatch(phone_id) else None,
        api_version=version if API_VERSION_RE.fullmatch(version) else DEFAULT_API_VERSION,
        access_token=token or None,
        # Variáveis de ambiente não descrevem modelo; o envio por elas usa texto livre.
        message_format="text" if cloud else "template",
        source="env" if cloud or token else "default",
    )


def load_settings(db: Session) -> EffectiveSettings:
    row = db.get(WhatsAppSettings, SETTINGS_ID, populate_existing=True)
    if row is None:
        return _from_env()

    token, unreadable = None, False
    if row.access_token_encrypted:
        try:
            token = decrypt_secret(row.access_token_encrypted)
        except SecretUnreadableError:
            unreadable = True
    return EffectiveSettings(
        provider=row.provider,
        sending_enabled=row.sending_enabled,
        phone_number_id=row.phone_number_id,
        api_version=row.api_version,
        access_token=token,
        token_unreadable=unreadable,
        message_format=row.message_format,
        template_name=row.template_name,
        template_language=row.template_language,
        template_params=row.template_params,
        source="database",
        row=row,
    )


def active_gateway(cfg: EffectiveSettings) -> WhatsAppGateway | None:
    """None mantém os jobs na fila sem gastar tentativas."""
    if not cfg.sending_enabled or not cfg.can_send():
        return None
    if cfg.provider == "cloud" and (config := cfg.cloud_config()):
        return CloudWhatsAppGateway(config)
    return FakeWhatsAppGateway()


def run_worker_cycle(db: Session) -> int:
    gateway = active_gateway(load_settings(db))
    if gateway is None:
        return 0
    # Um job por ciclo no envio real: pausar ou trocar de modo vale na mensagem seguinte.
    limit = 1 if isinstance(gateway, CloudWhatsAppGateway) else 20
    return process_batch(db, gateway, limit=limit)
