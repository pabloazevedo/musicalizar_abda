import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.enums import (
    AttendanceStatus,
    CalendarBreakKind,
    ConsentSignerRole,
    EnrollmentEndReason,
    EnrollmentStatus,
    MessageJobStatus,
    NoticeSegment,
    Role,
    SchoolShift,
    SessionStatus,
    StudentDocumentKind,
)


def _uuid() -> uuid.UUID:
    return uuid.uuid4()


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    email: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String, nullable=False)
    role: Mapped[Role] = mapped_column(
        Enum(Role, name="Role", create_constraint=False, create_type=False), nullable=False
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    teacher: Mapped["Teacher | None"] = relationship(back_populates="user", uselist=False)


class Teacher(Base):
    __tablename__ = "teachers"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    cpf: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    phone_e164: Mapped[str] = mapped_column(String, nullable=False)
    cep: Mapped[str | None] = mapped_column(String)
    address_street: Mapped[str | None] = mapped_column(String)
    address_number: Mapped[str | None] = mapped_column(String)
    address_complement: Mapped[str | None] = mapped_column(String)
    address_neighborhood: Mapped[str | None] = mapped_column(String)
    address_city: Mapped[str | None] = mapped_column(String)
    address_uf: Mapped[str | None] = mapped_column(String(2))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    user: Mapped[User] = relationship(back_populates="teacher")
    class_groups: Mapped[list["ClassGroup"]] = relationship(back_populates="teacher")


class Student(Base):
    __tablename__ = "students"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    full_name: Mapped[str] = mapped_column(String, nullable=False)
    cpf: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    rg: Mapped[str | None] = mapped_column(String)
    email: Mapped[str | None] = mapped_column(String)
    birth_date: Mapped[date | None] = mapped_column(Date)
    phone_e164: Mapped[str] = mapped_column(String, nullable=False)
    alt_phone_e164: Mapped[str | None] = mapped_column(String)
    cep: Mapped[str | None] = mapped_column(String)
    address_street: Mapped[str | None] = mapped_column(String)
    address_number: Mapped[str | None] = mapped_column(String)
    address_complement: Mapped[str | None] = mapped_column(String)
    address_neighborhood: Mapped[str | None] = mapped_column(String)
    address_city: Mapped[str | None] = mapped_column(String)
    address_uf: Mapped[str | None] = mapped_column(String(2))
    # Contratante / responsável legal (obrigatório se menor de 18)
    guardian_name: Mapped[str | None] = mapped_column(String)
    guardian_relationship: Mapped[str | None] = mapped_column(String)
    guardian_rg: Mapped[str | None] = mapped_column(String)
    guardian_cpf: Mapped[str | None] = mapped_column(String)
    guardian_phone_e164: Mapped[str | None] = mapped_column(String)
    # Preferências de curso / logística (ficha de inscrição)
    course_or_workshop: Mapped[str | None] = mapped_column(String)
    school_shift: Mapped[SchoolShift | None] = mapped_column(
        Enum(SchoolShift, name="SchoolShift", create_constraint=False, create_type=False)
    )
    schedule_preference: Mapped[str | None] = mapped_column(String)
    class_location: Mapped[str | None] = mapped_column(String)
    # Consentimentos (LGPD + autorização para estudar no Instituto)
    whatsapp_opt_in: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    lgpd_consent: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    enrollment_consent: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    consent_signer_role: Mapped[ConsentSignerRole | None] = mapped_column(
        Enum(
            ConsentSignerRole,
            name="ConsentSignerRole",
            create_constraint=False,
            create_type=False,
        )
    )
    consent_signed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    consent_signed_place: Mapped[str | None] = mapped_column(String)
    signer_full_name: Mapped[str | None] = mapped_column(String)
    institute_representative_name: Mapped[str | None] = mapped_column(String)
    notes: Mapped[str | None] = mapped_column(Text)
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Retenção LGPD: dados pessoais removidos após o prazo de guarda; frequência preservada
    anonymized_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_by_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    enrollments: Mapped[list["Enrollment"]] = relationship(back_populates="student")
    documents: Mapped[list["StudentDocument"]] = relationship(back_populates="student")


class StudentDocument(Base):
    """PDF/imagem assinado(a) da ficha de cadastro ou do prontuário social."""

    __tablename__ = "student_documents"
    __table_args__ = (
        UniqueConstraint("student_id", "kind", name="uq_student_documents_student_kind"),
        Index("ix_student_documents_student", "student_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    student_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("students.id", ondelete="RESTRICT"), nullable=False
    )
    kind: Mapped[StudentDocumentKind] = mapped_column(
        Enum(
            StudentDocumentKind,
            name="StudentDocumentKind",
            create_constraint=False,
            create_type=False,
        ),
        nullable=False,
    )
    original_filename: Mapped[str] = mapped_column(String, nullable=False)
    content_type: Mapped[str] = mapped_column(String, nullable=False)
    storage_path: Mapped[str] = mapped_column(String, nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    uploaded_by_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    student: Mapped[Student] = relationship(back_populates="documents")


class ClassGroup(Base):
    __tablename__ = "class_groups"
    __table_args__ = (Index("ix_class_groups_teacher_active", "teacher_id", "is_active"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    name: Mapped[str] = mapped_column(String, nullable=False)
    teacher_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("teachers.id"), nullable=False
    )
    instrument_or_subject: Mapped[str | None] = mapped_column(String)
    weekday: Mapped[int | None] = mapped_column(Integer)
    starts_at_local: Mapped[str | None] = mapped_column(String)
    duration_minutes: Mapped[int | None] = mapped_column(Integer)
    max_students: Mapped[int | None] = mapped_column(Integer)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_by_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    teacher: Mapped[Teacher] = relationship(back_populates="class_groups")
    enrollments: Mapped[list["Enrollment"]] = relationship(back_populates="class_group")
    attendance_sessions: Mapped[list["AttendanceSession"]] = relationship(back_populates="class_group")


class Enrollment(Base):
    __tablename__ = "enrollments"
    __table_args__ = (
        Index("ix_enrollments_student", "student_id"),
        Index("ix_enrollments_class", "class_group_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    class_group_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("class_groups.id", ondelete="RESTRICT"), nullable=False
    )
    student_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("students.id", ondelete="RESTRICT"), nullable=False
    )
    status: Mapped[EnrollmentStatus] = mapped_column(
        Enum(EnrollmentStatus, name="EnrollmentStatus", create_constraint=False, create_type=False),
        default=EnrollmentStatus.ACTIVE,
        nullable=False,
    )
    enrolled_at: Mapped[date] = mapped_column(Date, nullable=False)
    ended_at: Mapped[date | None] = mapped_column(Date)
    end_reason: Mapped[EnrollmentEndReason | None] = mapped_column(
        Enum(
            EnrollmentEndReason,
            name="EnrollmentEndReason",
            create_constraint=False,
            create_type=False,
        )
    )
    end_reason_notes: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    class_group: Mapped[ClassGroup] = relationship(back_populates="enrollments")
    student: Mapped[Student] = relationship(back_populates="enrollments")


class AttendanceSession(Base):
    __tablename__ = "attendance_sessions"
    __table_args__ = (
        UniqueConstraint("class_group_id", "session_date", name="attendance_sessions_class_group_id_session_date_key"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    class_group_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("class_groups.id", ondelete="RESTRICT"), nullable=False
    )
    session_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[SessionStatus] = mapped_column(
        Enum(SessionStatus, name="SessionStatus", create_constraint=False, create_type=False),
        default=SessionStatus.HELD,
        nullable=False,
    )
    status_reason: Mapped[str | None] = mapped_column(String)
    duration_minutes: Mapped[int | None] = mapped_column(Integer)
    content: Mapped[str | None] = mapped_column(Text)
    notes: Mapped[str | None] = mapped_column(Text)
    created_by_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    class_group: Mapped[ClassGroup] = relationship(back_populates="attendance_sessions")
    records: Mapped[list["AttendanceRecord"]] = relationship(
        back_populates="session", cascade="all, delete-orphan"
    )


class AttendanceRecord(Base):
    __tablename__ = "attendance_records"
    __table_args__ = (
        UniqueConstraint("session_id", "student_id", name="attendance_records_session_id_student_id_key"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    session_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("attendance_sessions.id", ondelete="RESTRICT"), nullable=False
    )
    student_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("students.id", ondelete="RESTRICT"), nullable=False
    )
    status: Mapped[AttendanceStatus] = mapped_column(
        Enum(AttendanceStatus, name="AttendanceStatus", create_constraint=False, create_type=False),
        nullable=False,
    )
    notes: Mapped[str | None] = mapped_column(Text)

    session: Mapped[AttendanceSession] = relationship(back_populates="records")


class Assessment(Base):
    __tablename__ = "assessments"
    __table_args__ = (
        Index("ix_assessments_teacher_date", "teacher_id", "assessed_at"),
        Index("ix_assessments_student", "student_id"),
        Index("ix_assessments_class", "class_group_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    student_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("students.id", ondelete="RESTRICT"), nullable=False
    )
    teacher_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("teachers.id"), nullable=False
    )
    class_group_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("class_groups.id")
    )
    assessed_at: Mapped[date] = mapped_column(Date, nullable=False)
    score: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    rubric_label: Mapped[str | None] = mapped_column(String)
    comment: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    student: Mapped["Student"] = relationship()
    class_group: Mapped["ClassGroup | None"] = relationship()


class Notice(Base):
    __tablename__ = "notices"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    created_by_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    title: Mapped[str] = mapped_column(String, nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    segment: Mapped[NoticeSegment] = mapped_column(
        Enum(NoticeSegment, name="NoticeSegment", create_constraint=False, create_type=False),
        nullable=False,
    )
    class_group_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("class_groups.id")
    )
    scheduled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    jobs: Mapped[list["MessageJob"]] = relationship(back_populates="notice")


class MessageJob(Base):
    __tablename__ = "message_jobs"
    __table_args__ = (Index("ix_message_jobs_status_next", "status", "next_attempt_at"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    notice_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("notices.id", ondelete="SET NULL")
    )
    to_phone_e164: Mapped[str] = mapped_column(String, nullable=False)
    payload: Mapped[dict] = mapped_column(JSONB, nullable=False)
    status: Mapped[MessageJobStatus] = mapped_column(
        Enum(MessageJobStatus, name="MessageJobStatus", create_constraint=False, create_type=False),
        default=MessageJobStatus.PENDING,
        nullable=False,
    )
    attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    next_attempt_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    last_error: Mapped[str | None] = mapped_column(Text)
    provider_message_id: Mapped[str | None] = mapped_column(String)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    notice: Mapped[Notice | None] = relationship(back_populates="jobs")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    actor_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    action: Mapped[str] = mapped_column(String, nullable=False)
    entity_type: Mapped[str] = mapped_column(String, nullable=False)
    entity_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    meta: Mapped[dict | None] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class CalendarBreak(Base):
    """Pausa de serviço/turma (não é recesso geral da ONG).

    Vinculada a uma turma quando `class_group_id` está preenchido; se nulo,
    aplica-se a todos os serviços (uso excepcional).
    """

    __tablename__ = "calendar_breaks"
    __table_args__ = (Index("ix_calendar_breaks_dates", "start_date", "end_date"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=_uuid)
    kind: Mapped[CalendarBreakKind] = mapped_column(
        Enum(CalendarBreakKind, name="CalendarBreakKind", create_constraint=False, create_type=False),
        nullable=False,
        default=CalendarBreakKind.SERVICE_PAUSE,
    )
    name: Mapped[str] = mapped_column(String, nullable=False)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    class_group_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("class_groups.id", ondelete="CASCADE")
    )
    notes: Mapped[str | None] = mapped_column(Text)
    created_by_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class WhatsAppSettings(Base):
    """Configuração única (id=1) do envio de avisos por WhatsApp."""

    __tablename__ = "whatsapp_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False, default=1)
    provider: Mapped[str] = mapped_column(String, nullable=False, default="fake")
    sending_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    phone_number_id: Mapped[str | None] = mapped_column(String)
    api_version: Mapped[str] = mapped_column(String, nullable=False)
    access_token_encrypted: Mapped[str | None] = mapped_column(Text)
    message_format: Mapped[str] = mapped_column(String, nullable=False, default="template")
    template_name: Mapped[str | None] = mapped_column(String)
    template_language: Mapped[str] = mapped_column(String, nullable=False, default="pt_BR")
    template_params: Mapped[int] = mapped_column(Integer, nullable=False, default=2)
    last_check_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_check_ok: Mapped[bool | None] = mapped_column(Boolean)
    last_check_detail: Mapped[str | None] = mapped_column(Text)
    updated_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL")
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
