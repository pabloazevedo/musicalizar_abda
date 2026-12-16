import enum


class Role(str, enum.Enum):
    COORDINATOR = "COORDINATOR"
    TEACHER = "TEACHER"
    SYSTEM_ANALYST = "SYSTEM_ANALYST"


class EnrollmentStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    PAUSED = "PAUSED"
    ENDED = "ENDED"


class AttendanceStatus(str, enum.Enum):
    PRESENT = "PRESENT"
    ABSENT = "ABSENT"
    LATE = "LATE"
    EXCUSED = "EXCUSED"


class SessionStatus(str, enum.Enum):
    """Status da aula (sessão) para previsto × realizado e diário de classe."""

    HELD = "HELD"  # realizada
    CANCELLED = "CANCELLED"
    HOLIDAY = "HOLIDAY"
    MAKEUP = "MAKEUP"  # reposição


class EnrollmentEndReason(str, enum.Enum):
    """Motivo de desligamento / encerramento da matrícula."""

    COMPLETED = "COMPLETED"
    DROPPED = "DROPPED"
    TRANSFERRED = "TRANSFERRED"
    OTHER = "OTHER"


class NoticeSegment(str, enum.Enum):
    MY_STUDENTS = "MY_STUDENTS"
    CLASS_GROUP = "CLASS_GROUP"
    EXPLICIT_PHONES = "EXPLICIT_PHONES"


class MessageJobStatus(str, enum.Enum):
    PENDING = "PENDING"
    SENDING = "SENDING"
    SENT = "SENT"
    FAILED = "FAILED"
    SKIPPED = "SKIPPED"


class SchoolShift(str, enum.Enum):
    MORNING = "MORNING"
    AFTERNOON = "AFTERNOON"
    EVENING = "EVENING"
    FULL_DAY = "FULL_DAY"


class ConsentSignerRole(str, enum.Enum):
    """Quem assina a autorização de estudo e o consentimento LGPD."""

    SELF = "SELF"  # aluno maior de 18 anos
    LEGAL_GUARDIAN = "LEGAL_GUARDIAN"  # pais/tutores/representante legal


class StudentDocumentKind(str, enum.Enum):
    """Documentos assinados anexados ao cadastro do aluno."""

    REGISTRATION_FORM = "REGISTRATION_FORM"  # Ficha de Cadastro Instituto ABDA
    SOCIAL_RECORD = "SOCIAL_RECORD"  # Prontuário de identificação e acompanhamento social


class CalendarBreakKind(str, enum.Enum):
    """Pausas por serviço (ONG não tem recesso geral) — ex.: ~15 dias em uma turma."""

    SERVICE_PAUSE = "SERVICE_PAUSE"  # pausa do serviço/turma (caso típico)
    ACTIVITY_SUSPENSION = "ACTIVITY_SUSPENSION"  # suspensão pontual das atividades
    OTHER = "OTHER"
