"""Adapter da WhatsApp Cloud API e criptografia de credenciais (sem rede)."""

from __future__ import annotations

import json
from dataclasses import replace

import httpx
import pytest

from app.core.config import get_settings
from app.core.secrets_box import SecretUnreadableError, decrypt_secret, encrypt_secret
from app.services import whatsapp
from app.services.whatsapp import CloudConfig, CloudWhatsAppGateway, WhatsAppError, template_param

pytestmark = pytest.mark.unit

SECRET = "credencial-de-teste-" + "x" * 10
CONFIG = CloudConfig(phone_number_id="1234567890", access_token=SECRET, template_name="aviso_escola")
NOTICE = "Recital\n\nSábado às 19h.\n\nTraga   o instrumento."


@pytest.fixture()
def meta(monkeypatch):
    def install(handler):
        monkeypatch.setattr(whatsapp, "http_transport", httpx.MockTransport(handler))

    return install


def test_send_posts_template_to_graph_api(meta):
    seen = []

    def handler(request: httpx.Request):
        seen.append(request)
        return httpx.Response(200, json={"messages": [{"id": "wamid.1"}]})

    meta(handler)
    assert CloudWhatsAppGateway(CONFIG).send("+5511987654321", NOTICE) == {"providerMessageId": "wamid.1"}
    [req] = seen
    assert str(req.url) == "https://graph.facebook.com/v27.0/1234567890/messages"
    assert req.headers["Authorization"] == f"Bearer {SECRET}"
    body = json.loads(req.content)
    assert body["to"] == "5511987654321"
    assert body["template"]["name"] == "aviso_escola"
    assert body["template"]["language"] == {"code": "pt_BR"}
    params = [p["text"] for p in body["template"]["components"][0]["parameters"]]
    assert params == ["Recital", "Sábado às 19h. | Traga o instrumento."]


def test_payload_variants():
    def payload(**kw):
        return CloudWhatsAppGateway(replace(CONFIG, **kw)).build_payload("+5511987654321", NOTICE)

    assert "components" not in payload(template_params=0)["template"]
    [single] = payload(template_params=1)["template"]["components"][0]["parameters"]
    assert single["text"].startswith("Recital: Sábado")
    assert payload(message_format="text")["text"]["body"] == NOTICE
    assert template_param(" \n\t ") == "-"


@pytest.mark.parametrize(
    ("status", "code", "retryable"),
    [(401, 190, False), (404, 132001, False), (429, 130429, True), (503, 999999, True), (400, 999999, False)],
)
def test_meta_errors_are_classified(meta, status, code, retryable):
    meta(lambda _: httpx.Response(status, json={"error": {"code": code, "message": f"bad {SECRET}"}}))
    with pytest.raises(WhatsAppError) as exc:
        CloudWhatsAppGateway(CONFIG).send("+5511987654321", NOTICE)
    assert exc.value.retryable is retryable
    assert SECRET not in str(exc.value)


def test_network_failure_is_retryable(meta):
    def handler(request):
        raise httpx.ConnectError("down", request=request)

    meta(handler)
    with pytest.raises(WhatsAppError) as exc:
        CloudWhatsAppGateway(CONFIG).check()
    assert exc.value.retryable


def test_secret_roundtrip_and_key_rotation(monkeypatch):
    stored = encrypt_secret(SECRET)
    assert SECRET not in stored
    assert decrypt_secret(stored) == SECRET
    assert SECRET not in repr(CONFIG)
    monkeypatch.setattr(get_settings(), "settings_encryption_key", "outra-chave")
    with pytest.raises(SecretUnreadableError):
        decrypt_secret(stored)
