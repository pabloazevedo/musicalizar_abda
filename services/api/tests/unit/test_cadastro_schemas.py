"""Unitários: validação dos DTOs de cadastro (aluno, professor, turma)."""

from datetime import date

import pytest
from pydantic import ValidationError

from app.models.enums import ConsentSignerRole, Role, SchoolShift
from app.schemas.common import CreateClassGroupIn, CreateStudentIn, CreateTeacherIn
from app.services.student_consent import StudentConsentError, validate_create_consent

VALID_CPF = "52998224725"
VALID_GUARDIAN_CPF = "45317828791"
VALID_PHONE = "+5511999887766"
VALID_GPHONE = "+5511912345678"


@pytest.mark.unit
def test_create_teacher_ok():
    dto = CreateTeacherIn(
        email="novo.prof@abda.org",
        displayName="Ana Silva",
        password="SenhaForte1",
        cpf=VALID_CPF,
        phoneE164=VALID_PHONE,
        role=Role.TEACHER,
    )
    assert dto.cpf == VALID_CPF
    assert dto.role == Role.TEACHER


@pytest.mark.unit
def test_create_teacher_normalizes_cpf():
    dto = CreateTeacherIn(
        email="a@b.co",
        displayName="Ana",
        password="SenhaForte1",
        cpf="529.982.247-25",
        phoneE164=VALID_PHONE,
    )
    assert dto.cpf == "52998224725"


@pytest.mark.unit
def test_create_teacher_rejects_invalid_cpf():
    with pytest.raises(ValidationError) as exc:
        CreateTeacherIn(
            email="a@b.co",
            displayName="Ana",
            password="SenhaForte1",
            cpf="11111111111",
            phoneE164=VALID_PHONE,
        )
    assert "CPF" in str(exc.value)


@pytest.mark.unit
def test_create_teacher_rejects_short_password():
    with pytest.raises(ValidationError):
        CreateTeacherIn(
            email="a@b.co",
            displayName="Ana",
            password="curta",
            cpf=VALID_CPF,
            phoneE164=VALID_PHONE,
        )


@pytest.mark.unit
def test_create_teacher_rejects_bad_phone():
    with pytest.raises(ValidationError):
        CreateTeacherIn(
            email="a@b.co",
            displayName="Ana",
            password="SenhaForte1",
            cpf=VALID_CPF,
            phoneE164="11999887766",
        )


def _minor_student(**extra):
    base = dict(
        fullName="João Silva",
        cpf=VALID_CPF,
        phoneE164=VALID_PHONE,
        birthDate=date(2012, 5, 10),
        guardianName="Maria Silva",
        guardianRelationship="Mãe",
        guardianCpf=VALID_GUARDIAN_CPF,
        guardianPhoneE164=VALID_GPHONE,
        lgpdConsent=True,
        enrollmentConsent=True,
        consentSignerRole=ConsentSignerRole.LEGAL_GUARDIAN,
        consentSignedPlace="São Paulo - SP",
        signerFullName="Maria Silva",
        courseOrWorkshop="Violão",
        schoolShift=SchoolShift.AFTERNOON,
    )
    base.update(extra)
    return CreateStudentIn(**base)


@pytest.mark.unit
def test_create_student_ok_minor():
    dto = _minor_student(rg="12.345.678-9", whatsappOptIn=True)
    assert dto.fullName == "João Silva"
    assert dto.cpf == VALID_CPF
    assert dto.consentSignerRole == ConsentSignerRole.LEGAL_GUARDIAN
    fields = validate_create_consent(dto)
    assert fields["lgpd_consent"] is True
    assert fields["enrollment_consent"] is True


@pytest.mark.unit
def test_create_student_adult_self_consent():
    dto = CreateStudentIn(
        fullName="Adulto Silva",
        cpf=VALID_CPF,
        phoneE164=VALID_PHONE,
        birthDate=date(2000, 1, 1),
        lgpdConsent=True,
        enrollmentConsent=True,
        consentSignerRole=ConsentSignerRole.SELF,
        consentSignedPlace="Rio de Janeiro - RJ",
        signerFullName="Adulto Silva",
    )
    fields = validate_create_consent(dto)
    assert fields["consent_signer_role"] == ConsentSignerRole.SELF


@pytest.mark.unit
def test_create_student_minor_rejects_self_signer():
    dto = _minor_student(consentSignerRole=ConsentSignerRole.SELF, signerFullName="João Silva")
    with pytest.raises(StudentConsentError, match="Menor de 18"):
        validate_create_consent(dto)


@pytest.mark.unit
def test_create_student_rejects_without_lgpd():
    dto = _minor_student(lgpdConsent=False)
    with pytest.raises(StudentConsentError, match="LGPD"):
        validate_create_consent(dto)


@pytest.mark.unit
def test_create_student_rejects_invalid_cpf():
    with pytest.raises(ValidationError):
        CreateStudentIn(
            fullName="João",
            cpf="123",
            phoneE164=VALID_PHONE,
            birthDate=date(2012, 5, 10),
        )


@pytest.mark.unit
def test_create_student_rejects_invalid_guardian_phone():
    with pytest.raises(ValidationError):
        CreateStudentIn(
            fullName="João Silva",
            cpf=VALID_CPF,
            phoneE164=VALID_PHONE,
            birthDate=date(2012, 5, 10),
            guardianPhoneE164="119999",
        )


@pytest.mark.unit
def test_create_class_group_ok():
    dto = CreateClassGroupIn(name="Violão 1", instrumentOrSubject="Violão")
    assert dto.name == "Violão 1"
    assert dto.teacherId is None


@pytest.mark.unit
def test_create_class_group_requires_name():
    with pytest.raises(ValidationError):
        CreateClassGroupIn(name="")
