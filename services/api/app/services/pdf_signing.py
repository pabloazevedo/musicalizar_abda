"""Assinatura digital PAdES dos PDFs de prestação de contas (Onda 3.3).

Usa um certificado PKCS#12 da ONG (ex.: e-CNPJ A1 ICP-Brasil) configurado por
PDF_SIGNING_P12_PATH ou PDF_SIGNING_P12_B64 + PDF_SIGNING_P12_PASSWORD.
"""

from __future__ import annotations

import base64
import io
import tempfile
from functools import lru_cache
from pathlib import Path

from pyhanko.pdf_utils.incremental_writer import IncrementalPdfFileWriter
from pyhanko.sign import signers
from pyhanko.sign.fields import SigSeedSubFilter

from app.core.settings import pdf_signing_p12_b64, pdf_signing_p12_password, pdf_signing_p12_path


class SigningNotConfiguredError(RuntimeError):
    pass


def signing_configured() -> bool:
    return bool(pdf_signing_p12_path() or pdf_signing_p12_b64())


@lru_cache(maxsize=4)
def _load_signer(path: str, b64: str, password: str) -> signers.SimpleSigner:
    passphrase = password.encode() if password else None
    if path:
        signer = signers.SimpleSigner.load_pkcs12(path, passphrase=passphrase)
    else:
        with tempfile.TemporaryDirectory() as tmp:
            p12 = Path(tmp) / "signer.p12"
            p12.write_bytes(base64.b64decode(b64))
            signer = signers.SimpleSigner.load_pkcs12(str(p12), passphrase=passphrase)
    if signer is None:
        raise SigningNotConfiguredError("Certificado PKCS#12 inválido ou senha incorreta")
    return signer


def signer_subject() -> str | None:
    if not signing_configured():
        return None
    signer = _load_signer(pdf_signing_p12_path(), pdf_signing_p12_b64(), pdf_signing_p12_password())
    return signer.signing_cert.subject.human_friendly


def sign_pdf(pdf: bytes, *, reason: str, location: str = "Osasco - SP") -> bytes:
    if not signing_configured():
        raise SigningNotConfiguredError("Assinatura digital não configurada")
    signer = _load_signer(pdf_signing_p12_path(), pdf_signing_p12_b64(), pdf_signing_p12_password())
    writer = IncrementalPdfFileWriter(io.BytesIO(pdf))
    meta = signers.PdfSignatureMetadata(
        field_name="AssinaturaInstituto",
        reason=reason,
        location=location,
        subfilter=SigSeedSubFilter.PADES,
    )
    out = signers.sign_pdf(writer, meta, signer=signer)
    return out.getvalue()
