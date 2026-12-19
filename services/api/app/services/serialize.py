from datetime import date, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from app.core.br_validators import age_from_birth_date
from app.core.rbac import role_label_pt
from app.models import (
    Assessment,
    AttendanceRecord,
    AttendanceSession,
    ClassGroup,
    Enrollment,
    MessageJob,
    Student,
    StudentDocument,
    Teacher,
    User,
)
from app.models.enums import EnrollmentStatus
from app.services.student_consent import is_study_authorized
from app.services.student_documents import kind_label


def _v(value: Any) -> Any:
    if isinstance(value, UUID):
        return str(value)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, Decimal):
        return float(value)
    if hasattr(value, "value"):
        return value.value
    return value


def user_public(user: User, *, is_teacher: bool | None = None) -> dict:
    teacher = is_teacher if is_teacher is not None else user.teacher is not None
    return {
        "id": str(user.id),
        "email": user.email,
        "displayName": user.display_name,
        "role": user.role.value,
        "roleLabel": role_label_pt(user.role.value),
        "isTeacher": teacher,
        "isActive": user.is_active,
        "createdAt": _v(user.created_at),
        "updatedAt": _v(user.updated_at),
    }


def teacher_public(user: User) -> dict:
    t: Teacher | None = user.teacher
    return {
        **user_public(user, is_teacher=True),
        "cpf": t.cpf if t else None,
        "phoneE164": t.phone_e164 if t else None,
        "cep": t.cep if t else None,
        "addressStreet": t.address_street if t else None,
        "addressNumber": t.address_number if t else None,
        "addressComplement": t.address_complement if t else None,
        "addressNeighborhood": t.address_neighborhood if t else None,
        "addressCity": t.address_city if t else None,
        "addressUf": t.address_uf if t else None,
    }


def student_document_public(doc: StudentDocument) -> dict:
    return {
        "id": str(doc.id),
        "studentId": str(doc.student_id),
        "kind": doc.kind.value,
        "kindLabel": kind_label(doc.kind),
        "originalFilename": doc.original_filename,
        "contentType": doc.content_type,
        "sizeBytes": doc.size_bytes,
        "uploadedByUserId": str(doc.uploaded_by_user_id),
        "downloadPath": f"/students/{doc.student_id}/documents/{doc.id}/download",
        "createdAt": _v(doc.created_at),
        "updatedAt": _v(doc.updated_at),
    }


def _student_current_classes(s: Student) -> list[dict]:
    if "enrollments" not in s.__dict__ or s.enrollments is None:
        return []
    out: list[dict] = []
    for e in s.enrollments:
        if e.status not in (EnrollmentStatus.ACTIVE, EnrollmentStatus.PAUSED):
            continue
        cg_name = None
        if "class_group" in e.__dict__ and e.class_group is not None:
            cg_name = e.class_group.name
        out.append(
            {
                "enrollmentId": str(e.id),
                "classGroupId": str(e.class_group_id),
                "classGroupName": cg_name,
                "status": e.status.value,
            }
        )
    out.sort(key=lambda c: (0 if c["status"] == "ACTIVE" else 1, c["classGroupName"] or ""))
    return out


def student_public(s: Student, *, for_list: bool = False) -> dict:
    age = age_from_birth_date(s.birth_date) if s.birth_date else None
    docs = []
    if "documents" in s.__dict__ and s.documents is not None:
        docs = [student_document_public(d) for d in s.documents]
    current_classes = _student_current_classes(s)
    data = {
        "id": str(s.id),
        "fullName": s.full_name,
        "cpf": s.cpf,
        "rg": s.rg,
        "email": s.email,
        "birthDate": _v(s.birth_date),
        "age": age,
        "phoneE164": s.phone_e164,
        "altPhoneE164": s.alt_phone_e164,
        "cep": s.cep,
        "addressStreet": s.address_street,
        "addressNumber": s.address_number,
        "addressComplement": s.address_complement,
        "addressNeighborhood": s.address_neighborhood,
        "addressCity": s.address_city,
        "addressUf": s.address_uf,
        "guardianName": s.guardian_name,
        "guardianRelationship": s.guardian_relationship,
        "guardianRg": s.guardian_rg,
        "guardianCpf": s.guardian_cpf,
        "guardianPhoneE164": s.guardian_phone_e164,
        "courseOrWorkshop": s.course_or_workshop,
        "schoolShift": _v(s.school_shift),
        "schedulePreference": s.schedule_preference,
        "classLocation": s.class_location,
        "whatsappOptIn": s.whatsapp_opt_in,
        "lgpdConsent": s.lgpd_consent,
        "enrollmentConsent": s.enrollment_consent,
        "consentSignerRole": _v(s.consent_signer_role),
        "consentSignedAt": _v(s.consent_signed_at),
        "consentSignedPlace": s.consent_signed_place,
        "signerFullName": s.signer_full_name,
        "instituteRepresentativeName": s.institute_representative_name,
        "studyAuthorized": is_study_authorized(s),
        "currentClasses": current_classes,
        "hasActiveEnrollment": any(c["status"] == "ACTIVE" for c in current_classes),
        "documents": docs,
        "notes": s.notes,
        "archivedAt": _v(s.archived_at),
        "anonymizedAt": _v(s.anonymized_at),
        "createdByUserId": str(s.created_by_user_id),
        "createdAt": _v(s.created_at),
        "updatedAt": _v(s.updated_at),
    }
    if for_list:
        for key in (
            "cpf",
            "rg",
            "email",
            "birthDate",
            "phoneE164",
            "altPhoneE164",
            "cep",
            "addressStreet",
            "addressNumber",
            "addressComplement",
            "addressNeighborhood",
            "addressCity",
            "addressUf",
            "guardianName",
            "guardianRelationship",
            "guardianRg",
            "guardianCpf",
            "guardianPhoneE164",
            "lgpdConsent",
            "enrollmentConsent",
            "consentSignerRole",
            "consentSignedAt",
            "consentSignedPlace",
            "documents",
            "notes",
            "signerFullName",
            "instituteRepresentativeName",
            "createdByUserId",
        ):
            data.pop(key, None)
    return data


def class_group_public(cg: ClassGroup) -> dict:
    return {
        "id": str(cg.id),
        "name": cg.name,
        "teacherId": str(cg.teacher_id),
        "instrumentOrSubject": cg.instrument_or_subject,
        "weekday": cg.weekday,
        "startsAtLocal": cg.starts_at_local,
        "durationMinutes": cg.duration_minutes,
        "maxStudents": cg.max_students,
        "isActive": cg.is_active,
        "archivedAt": _v(cg.archived_at),
        "createdByUserId": str(cg.created_by_user_id),
        "createdAt": _v(cg.created_at),
        "updatedAt": _v(cg.updated_at),
    }


def enrollment_public(e: Enrollment) -> dict:
    return {
        "id": str(e.id),
        "classGroupId": str(e.class_group_id),
        "studentId": str(e.student_id),
        "status": e.status.value,
        "enrolledAt": _v(e.enrolled_at),
        "endedAt": _v(e.ended_at),
        "endReason": _v(e.end_reason),
        "endReasonNotes": e.end_reason_notes,
        "createdAt": _v(e.created_at),
        # Nested student sem PII — a ficha completa fica em GET /students/:id
        "student": student_public(e.student, for_list=True) if e.student else None,
    }


def attendance_record_public(r: AttendanceRecord) -> dict:
    return {
        "id": str(r.id),
        "sessionId": str(r.session_id),
        "studentId": str(r.student_id),
        "status": r.status.value,
        "notes": r.notes,
    }


def attendance_session_public(s: AttendanceSession) -> dict:
    return {
        "id": str(s.id),
        "classGroupId": str(s.class_group_id),
        "sessionDate": _v(s.session_date),
        "status": _v(s.status),
        "statusReason": s.status_reason,
        "durationMinutes": s.duration_minutes,
        "content": s.content,
        "notes": s.notes,
        "createdByUserId": str(s.created_by_user_id),
        "createdAt": _v(s.created_at),
        "updatedAt": _v(getattr(s, "updated_at", None)),
        "records": [attendance_record_public(r) for r in (s.records or [])],
    }


def assessment_public(a: Assessment) -> dict:
    student_name = None
    if "student" in a.__dict__ and a.student is not None:
        student_name = a.student.full_name
    class_name = None
    if "class_group" in a.__dict__ and a.class_group is not None:
        class_name = a.class_group.name
    return {
        "id": str(a.id),
        "studentId": str(a.student_id),
        "studentName": student_name,
        "teacherId": str(a.teacher_id),
        "classGroupId": str(a.class_group_id) if a.class_group_id else None,
        "classGroupName": class_name,
        "assessedAt": _v(a.assessed_at),
        "score": _v(a.score),
        "rubricLabel": a.rubric_label,
        "comment": a.comment,
        "createdAt": _v(a.created_at),
        "updatedAt": _v(a.updated_at),
    }


def job_public(j: MessageJob) -> dict:
    return {
        "id": str(j.id),
        "noticeId": str(j.notice_id) if j.notice_id else None,
        "toPhoneE164": j.to_phone_e164,
        "payload": j.payload,
        "status": j.status.value,
        "attempts": j.attempts,
        "nextAttemptAt": _v(j.next_attempt_at),
        "lastError": j.last_error,
        "providerMessageId": j.provider_message_id,
        "createdAt": _v(j.created_at),
        "updatedAt": _v(j.updated_at),
    }
