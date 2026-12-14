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
