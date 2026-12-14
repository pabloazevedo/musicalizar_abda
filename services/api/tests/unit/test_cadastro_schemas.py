"""Unitários: validação dos DTOs de cadastro (aluno, professor, turma)."""

import pytest
from pydantic import ValidationError

from app.models.enums import Role
from app.schemas.common import CreateClassGroupIn, CreateStudentIn, CreateTeacherIn

VALID_CPF = "52998224725"
VALID_PHONE = "+5511999887766"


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


@pytest.mark.unit
def test_create_student_ok():
    dto = CreateStudentIn(
        fullName="João Silva",
        cpf=VALID_CPF,
        phoneE164=VALID_PHONE,
        birthDate="2012-05-10",
        guardianName="Maria Silva",
        guardianPhoneE164="+5511912345678",
        whatsappOptIn=True,
    )
    assert dto.fullName == "João Silva"
    assert dto.cpf == VALID_CPF


@pytest.mark.unit
def test_create_student_rejects_invalid_cpf():
    with pytest.raises(ValidationError):
        CreateStudentIn(
            fullName="João",
            cpf="123",
            phoneE164=VALID_PHONE,
        )


@pytest.mark.unit
def test_create_student_rejects_invalid_guardian_phone():
    with pytest.raises(ValidationError):
        CreateStudentIn(
            fullName="João Silva",
            cpf=VALID_CPF,
            phoneE164=VALID_PHONE,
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
