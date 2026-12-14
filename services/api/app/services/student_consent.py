"""Regras de cadastro / autorização de estudo (maioridade + LGPD)."""

from __future__ import annotations

from datetime import date, datetime, timezone

from app.core.br_validators import age_from_birth_date
from app.models import Student
from app.models.enums import ConsentSignerRole
from app.schemas.common import CreateStudentIn, UpdateStudentIn


class StudentConsentError(ValueError):
    pass


def is_study_authorized(student: Student) -> bool:
    return bool(
        student.lgpd_consent
        and student.enrollment_consent
        and student.consent_signer_role is not None
        and student.signer_full_name
        and student.consent_signed_at is not None
        and student.birth_date is not None
    )


def _require_guardian(
    *,
    name: str | None,
    relationship: str | None,
    phone: str | None,
    cpf: str | None,
) -> None:
    missing: list[str] = []
    if not name:
        missing.append("nome do contratante/responsável")
    if not relationship:
        missing.append("parentesco/vínculo")
    if not phone:
        missing.append("telefone do responsável")
    if not cpf:
        missing.append("CPF do responsável")
    if missing:
        raise StudentConsentError(
            "Para menor de 18 anos informe: " + ", ".join(missing)
        )


def validate_create_consent(dto: CreateStudentIn) -> dict:
    """Valida e devolve campos de consentimento prontos para persistir."""
    if not dto.birthDate:
        raise StudentConsentError("Data de nascimento é obrigatória")

    age = age_from_birth_date(dto.birthDate)
    signer = dto.consentSignerRole

    if not dto.lgpdConsent:
        raise StudentConsentError(
            "Consentimento LGPD é obrigatório para cadastro e tratamento de dados"
        )
    if not dto.enrollmentConsent:
        raise StudentConsentError(
            "Autorização para estudar no Instituto Abda é obrigatória"
        )
    if not signer:
        raise StudentConsentError("Informe quem assina a autorização (aluno ou responsável)")
    if not dto.signerFullName or not dto.signerFullName.strip():
        raise StudentConsentError("Nome completo do assinante é obrigatório")
    if not dto.consentSignedPlace or not dto.consentSignedPlace.strip():
        raise StudentConsentError("Local da assinatura é obrigatório")

    if age < 18:
        if signer != ConsentSignerRole.LEGAL_GUARDIAN:
            raise StudentConsentError(
                "Menor de 18 anos: a autorização deve ser assinada por pais, tutores "
                "ou representante legal (Código Civil / LGPD)"
            )
        _require_guardian(
            name=dto.guardianName,
            relationship=dto.guardianRelationship,
            phone=dto.guardianPhoneE164,
            cpf=dto.guardianCpf,
        )
    elif signer == ConsentSignerRole.LEGAL_GUARDIAN:
        _require_guardian(
            name=dto.guardianName,
            relationship=dto.guardianRelationship,
            phone=dto.guardianPhoneE164,
            cpf=dto.guardianCpf,
        )
    elif signer == ConsentSignerRole.SELF:
        pass
    else:
        exhaustive_check: ConsentSignerRole = signer
        raise StudentConsentError(f"Papel de assinante inválido: {exhaustive_check}")

    signed_at = dto.consentSignedAt or datetime.now(timezone.utc)
    return {
        "lgpd_consent": True,
        "enrollment_consent": True,
        "consent_signer_role": signer,
        "consent_signed_at": signed_at,
        "consent_signed_place": dto.consentSignedPlace.strip(),
        "signer_full_name": dto.signerFullName.strip(),
        "institute_representative_name": (
            dto.instituteRepresentativeName.strip()
            if dto.instituteRepresentativeName
            else None
        ),
    }


def validate_update_consent(
    student: Student,
    dto: UpdateStudentIn,
) -> None:
    birth = dto.birthDate if dto.birthDate is not None else student.birth_date
    if not birth:
        raise StudentConsentError("Data de nascimento é obrigatória")

    age = age_from_birth_date(birth)
    gname = dto.guardianName if dto.guardianName is not None else student.guardian_name
    grel = (
        dto.guardianRelationship
        if dto.guardianRelationship is not None
        else student.guardian_relationship
    )
    gphone = (
        dto.guardianPhoneE164
        if dto.guardianPhoneE164 is not None
        else student.guardian_phone_e164
    )
    gcpf = dto.guardianCpf if dto.guardianCpf is not None else student.guardian_cpf
    signer = (
        dto.consentSignerRole
        if dto.consentSignerRole is not None
        else student.consent_signer_role
    )

    if age < 18:
        if signer != ConsentSignerRole.LEGAL_GUARDIAN:
            raise StudentConsentError(
                "Menor de 18 anos: a autorização deve ser assinada por pais, tutores "
                "ou representante legal"
            )
        _require_guardian(name=gname, relationship=grel, phone=gphone, cpf=gcpf)

    lgpd = dto.lgpdConsent if dto.lgpdConsent is not None else student.lgpd_consent
    enroll = (
        dto.enrollmentConsent
        if dto.enrollmentConsent is not None
        else student.enrollment_consent
    )
    if lgpd is False:
        raise StudentConsentError("Consentimento LGPD não pode ser removido do cadastro ativo")
    if enroll is False:
        raise StudentConsentError(
            "Autorização de estudo não pode ser removida sem encerrar o vínculo"
        )
