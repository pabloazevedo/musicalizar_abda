from datetime import date, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.core.br_validators import (
    is_valid_brazilian_mobile_e164,
    is_valid_cpf,
    is_valid_uf,
    normalize_cep,
    normalize_cpf,
)
from app.models.enums import (
    AttendanceStatus,
    ConsentSignerRole,
    EnrollmentEndReason,
    EnrollmentStatus,
    NoticeSegment,
    Role,
    SchoolShift,
    SessionStatus,
)


class OrmModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class AddressMixin(BaseModel):
    cep: str | None = None
    addressStreet: str | None = None
    addressNumber: str | None = None
    addressComplement: str | None = None
    addressNeighborhood: str | None = None
    addressCity: str | None = None
    addressUf: str | None = None

    @field_validator("cep")
    @classmethod
    def _cep(cls, v: str | None) -> str | None:
        if not v:
            return v
        digits = normalize_cep(v)
        if len(digits) != 8:
            raise ValueError("CEP inválido")
        return digits

    @field_validator("addressUf")
    @classmethod
    def _uf(cls, v: str | None) -> str | None:
        if not v:
            return v
        u = v.upper()
        if not is_valid_uf(u):
            raise ValueError("UF inválida")
        return u


def assert_address_complete(dto: AddressMixin) -> None:
    if not dto.cep:
        return
    required = [
        dto.addressStreet,
        dto.addressNumber,
        dto.addressNeighborhood,
        dto.addressCity,
        dto.addressUf,
    ]
    if any(not x for x in required):
        raise ValueError("Endereço incompleto: informe logradouro, número, bairro, cidade e UF")


def address_dict(dto: AddressMixin) -> dict[str, Any]:
    if not dto.cep:
        return {}
    return {
        "cep": dto.cep,
        "address_street": dto.addressStreet,
        "address_number": dto.addressNumber,
        "address_complement": dto.addressComplement,
        "address_neighborhood": dto.addressNeighborhood,
        "address_city": dto.addressCity,
        "address_uf": dto.addressUf,
    }


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class LoginUserOut(BaseModel):
    id: str
    email: str
    role: Role
    roleLabel: str
    displayName: str
    isTeacher: bool


class LoginOut(BaseModel):
    accessToken: str
    expiresIn: int
    user: LoginUserOut


class CreateTeacherIn(AddressMixin):
    email: EmailStr
    displayName: str = Field(min_length=2)
    password: str = Field(min_length=8)
    cpf: str
    phoneE164: str
    role: Role | None = Role.TEACHER

    @field_validator("cpf")
    @classmethod
    def _cpf(cls, v: str) -> str:
        if not is_valid_cpf(v):
            raise ValueError("CPF inválido")
        return normalize_cpf(v)

    @field_validator("phoneE164")
    @classmethod
    def _phone(cls, v: str) -> str:
        if not is_valid_brazilian_mobile_e164(v):
            raise ValueError("Telefone deve ser celular BR em E.164 (+55…)")
        return v


class AttachTeacherIn(AddressMixin):
    userId: UUID
    cpf: str
    phoneE164: str

    @field_validator("cpf")
    @classmethod
    def _cpf(cls, v: str) -> str:
        if not is_valid_cpf(v):
            raise ValueError("CPF inválido")
        return normalize_cpf(v)

    @field_validator("phoneE164")
    @classmethod
    def _phone(cls, v: str) -> str:
        if not is_valid_brazilian_mobile_e164(v):
            raise ValueError("Telefone deve ser celular BR em E.164 (+55…)")
        return v


class UpdateTeacherIn(AddressMixin):
    displayName: str | None = Field(default=None, min_length=2)
    cpf: str | None = None
    phoneE164: str | None = None
    isActive: bool | None = None
    password: str | None = Field(default=None, min_length=8)
    role: Role | None = None
    transferClassesTo: UUID | None = None

    @field_validator("displayName")
    @classmethod
    def _name(cls, v: str | None) -> str | None:
        if v is None:
            return v
        v = v.strip()
        if len(v) < 2:
            raise ValueError("Nome deve ter ao menos 2 caracteres")
        return v

    @field_validator("cpf")
    @classmethod
    def _cpf(cls, v: str | None) -> str | None:
        if v is None:
            return v
        if not is_valid_cpf(v):
            raise ValueError("CPF inválido")
        return normalize_cpf(v)

    @field_validator("phoneE164")
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        if v is None:
            return v
        if not is_valid_brazilian_mobile_e164(v):
            raise ValueError("Telefone deve ser celular BR em E.164 (+55…)")
        return v


class CreateStaffUserIn(BaseModel):
    email: EmailStr
    displayName: str = Field(min_length=2)
    password: str = Field(min_length=8)
    role: Role
    alsoTeacher: bool | None = False
    cpf: str | None = None
    phoneE164: str | None = None

    @field_validator("cpf")
    @classmethod
    def _cpf(cls, v: str | None) -> str | None:
        if v is None:
            return v
        if not is_valid_cpf(v):
            raise ValueError("CPF inválido")
        return normalize_cpf(v)

    @field_validator("phoneE164")
    @classmethod
    def _phone(cls, v: str | None) -> str | None:
        if v is None:
            return v
        if not is_valid_brazilian_mobile_e164(v):
            raise ValueError("Telefone deve ser celular BR em E.164 (+55…)")
        return v


class UpdateUserIn(BaseModel):
    displayName: str | None = Field(default=None, min_length=2)
    isActive: bool | None = None
    role: Role | None = None
    password: str | None = Field(default=None, min_length=8)


class CreateStudentIn(AddressMixin):
    fullName: str = Field(min_length=2)
    cpf: str
    rg: str | None = None
    email: EmailStr | None = None
    birthDate: date
    phoneE164: str
    altPhoneE164: str | None = None
    guardianName: str | None = None
    guardianRelationship: str | None = None
    guardianRg: str | None = None
    guardianCpf: str | None = None
    guardianPhoneE164: str | None = None
    courseOrWorkshop: str | None = None
    schoolShift: SchoolShift | None = None
    schedulePreference: str | None = None
    classLocation: str | None = None
    whatsappOptIn: bool | None = False
    lgpdConsent: bool = False
    enrollmentConsent: bool = False
    consentSignerRole: ConsentSignerRole | None = None
    consentSignedAt: datetime | None = None
    consentSignedPlace: str | None = None
    signerFullName: str | None = None
    instituteRepresentativeName: str | None = None
    notes: str | None = None

    @field_validator("cpf")
    @classmethod
    def _cpf(cls, v: str) -> str:
        if not is_valid_cpf(v):
            raise ValueError("CPF inválido")
        return normalize_cpf(v)

    @field_validator("guardianCpf")
    @classmethod
    def _gcpf(cls, v: str | None) -> str | None:
        if v is None:
            return v
        if not is_valid_cpf(v):
            raise ValueError("CPF inválido")
        return normalize_cpf(v)

    @field_validator("phoneE164")
    @classmethod
    def _phone(cls, v: str) -> str:
        if not is_valid_brazilian_mobile_e164(v):
            raise ValueError("Telefone deve ser celular BR em E.164 (+55…)")
        return v

    @field_validator("altPhoneE164", "guardianPhoneE164")
    @classmethod
    def _opt_phone(cls, v: str | None) -> str | None:
        if v is None:
            return v
        if not is_valid_brazilian_mobile_e164(v):
            raise ValueError("Telefone deve ser celular BR em E.164 (+55…)")
        return v


class UpdateStudentIn(AddressMixin):
    fullName: str | None = Field(default=None, min_length=2)
    cpf: str | None = None
    rg: str | None = None
    email: EmailStr | None = None
    birthDate: date | None = None
    phoneE164: str | None = None
    altPhoneE164: str | None = None
    guardianName: str | None = None
    guardianRelationship: str | None = None
    guardianRg: str | None = None
    guardianCpf: str | None = None
    guardianPhoneE164: str | None = None
    courseOrWorkshop: str | None = None
    schoolShift: SchoolShift | None = None
    schedulePreference: str | None = None
    classLocation: str | None = None
    whatsappOptIn: bool | None = None
    lgpdConsent: bool | None = None
    enrollmentConsent: bool | None = None
    consentSignerRole: ConsentSignerRole | None = None
    consentSignedAt: datetime | None = None
    consentSignedPlace: str | None = None
    signerFullName: str | None = None
    instituteRepresentativeName: str | None = None
    notes: str | None = None

    @field_validator("cpf", "guardianCpf")
    @classmethod
    def _opt_cpf(cls, v: str | None) -> str | None:
        if v is None:
            return v
        if not is_valid_cpf(v):
            raise ValueError("CPF inválido")
        return normalize_cpf(v)

    @field_validator("phoneE164", "altPhoneE164", "guardianPhoneE164")
    @classmethod
    def _opt_phone(cls, v: str | None) -> str | None:
        if v is None:
            return v
        if not is_valid_brazilian_mobile_e164(v):
            raise ValueError("Telefone deve ser celular BR em E.164 (+55…)")
        return v


class CreateClassGroupIn(BaseModel):
    name: str = Field(min_length=1)
    instrumentOrSubject: str | None = None
    weekday: int | None = None
    startsAtLocal: str | None = None
    durationMinutes: int | None = Field(default=None, ge=15, le=480)
    maxStudents: int | None = Field(default=None, ge=1, le=500)
    teacherId: UUID | None = None


class UpdateClassGroupIn(BaseModel):
    name: str | None = Field(default=None, min_length=1)
    instrumentOrSubject: str | None = None
    weekday: int | None = None
    startsAtLocal: str | None = None
    durationMinutes: int | None = Field(default=None, ge=15, le=480)
    maxStudents: int | None = Field(default=None, ge=1, le=500)
    isActive: bool | None = None
    teacherId: UUID | None = None


class CreateEnrollmentIn(BaseModel):
    studentId: UUID
    enrolledAt: date


class UpdateEnrollmentIn(BaseModel):
    status: EnrollmentStatus
    endedAt: date | None = None
    endReason: EnrollmentEndReason | None = None
    endReasonNotes: str | None = None


class AttendanceRecordIn(BaseModel):
    studentId: UUID
    status: AttendanceStatus
    notes: str | None = None


class CreateAttendanceIn(BaseModel):
    sessionDate: date
    records: list[AttendanceRecordIn] = Field(default_factory=list)
    notes: str | None = None
    status: SessionStatus | None = SessionStatus.HELD
    statusReason: str | None = None
    durationMinutes: int | None = Field(default=None, ge=15, le=480)
    content: str | None = None


class CreateAssessmentIn(BaseModel):
    studentId: UUID
    classGroupId: UUID | None = None
    assessedAt: date
    score: Decimal | None = Field(default=None, ge=0, le=10)
    rubricLabel: str | None = None
    comment: str = Field(min_length=1)
    teacherId: UUID | None = None


class UpdateAssessmentIn(BaseModel):
    assessedAt: date | None = None
    score: Decimal | None = Field(default=None, ge=0, le=10)
    rubricLabel: str | None = None
    comment: str | None = Field(default=None, min_length=1)
    clearScore: bool = False


class BatchAssessmentItemIn(BaseModel):
    studentId: UUID
    score: Decimal | None = Field(default=None, ge=0, le=10)
    comment: str = Field(min_length=1)


class CreateAssessmentsBatchIn(BaseModel):
    classGroupId: UUID
    assessedAt: date
    rubricLabel: str | None = None
    items: list[BatchAssessmentItemIn] = Field(min_length=1)
    teacherId: UUID | None = None


class CreateNoticeIn(BaseModel):
    title: str = Field(min_length=1)
    body: str = Field(min_length=1)
    segment: NoticeSegment
    classGroupId: UUID | None = None
    scheduledAt: datetime | None = None
    phones: list[str] | None = None
