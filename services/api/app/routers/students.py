from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.access import assert_student_access
from app.core.deps import get_current_user
from app.core.rbac import AuthUser, is_staff
from app.db.session import get_db
from app.models import AuditLog, Enrollment, EnrollmentStatus, Student, StudentDocument
from app.models.enums import StudentDocumentKind
from app.schemas.common import (
    CreateStudentIn,
    UpdateStudentIn,
    address_dict,
    assert_address_complete,
)
from app.services.serialize import student_document_public, student_public
from app.services.student_consent import (
    StudentConsentError,
    validate_create_consent,
    validate_update_consent,
)
from app.services.student_documents import (
    StudentDocumentError,
    delete_if_exists,
    kind_label,
    object_exists,
    open_bytes,
    read_upload,
    relative_storage_path,
    write_bytes,
)

router = APIRouter(prefix="/students", tags=["students"])


def _consent_http(exc: StudentConsentError) -> HTTPException:
    return HTTPException(
        status_code=400,
        detail={"code": "VALIDATION_ERROR", "message": str(exc)},
    )


@router.post("", status_code=201)
def create_student(
    dto: CreateStudentIn,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    try:
        consent_fields = validate_create_consent(dto)
        assert_address_complete(dto)
    except StudentConsentError as exc:
        raise _consent_http(exc) from exc
    except ValueError as exc:
        raise HTTPException(
            status_code=400, detail={"code": "VALIDATION_ERROR", "message": str(exc)}
        ) from exc

    if db.scalar(select(Student).where(Student.cpf == dto.cpf)):
        raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": "CPF já cadastrado"})

    student = Student(
        full_name=dto.fullName.strip(),
        cpf=dto.cpf,
        rg=dto.rg.strip() if dto.rg else None,
        email=dto.email.lower().strip() if dto.email else None,
        birth_date=dto.birthDate,
        phone_e164=dto.phoneE164,
        alt_phone_e164=dto.altPhoneE164,
        guardian_name=dto.guardianName.strip() if dto.guardianName else None,
        guardian_relationship=(
            dto.guardianRelationship.strip() if dto.guardianRelationship else None
        ),
        guardian_rg=dto.guardianRg.strip() if dto.guardianRg else None,
        guardian_cpf=dto.guardianCpf,
        guardian_phone_e164=dto.guardianPhoneE164,
        course_or_workshop=dto.courseOrWorkshop.strip() if dto.courseOrWorkshop else None,
        school_shift=dto.schoolShift,
        schedule_preference=dto.schedulePreference.strip() if dto.schedulePreference else None,
        class_location=dto.classLocation.strip() if dto.classLocation else None,
        whatsapp_opt_in=bool(dto.whatsappOptIn),
        notes=dto.notes,
        created_by_user_id=UUID(user.user_id),
        **consent_fields,
        **address_dict(dto),
    )
    db.add(student)
    db.flush()
    db.add(
        AuditLog(
            actor_user_id=UUID(user.user_id),
            action="student.create",
            entity_type="student",
            entity_id=student.id,
            meta={
                "consentSignerRole": consent_fields["consent_signer_role"].value,
                "lgpdConsent": True,
                "enrollmentConsent": True,
            },
        )
    )
    db.commit()
    db.refresh(student)
    return {"data": student_public(student)}


_STUDENT_LIST_LOAD = (
    selectinload(Student.enrollments).joinedload(Enrollment.class_group),
)


@router.get("")
def list_students(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    if is_staff(user):
        rows = db.scalars(
            select(Student).options(*_STUDENT_LIST_LOAD).order_by(Student.full_name)
        ).all()
    else:
        rows = db.scalars(
            select(Student)
            .where(
                or_(
                    Student.created_by_user_id == UUID(user.user_id),
                    Student.enrollments.any(
                        (Enrollment.status == EnrollmentStatus.ACTIVE)
                        & (Enrollment.class_group.has(teacher_id=UUID(user.user_id)))
                    ),
                )
            )
            .options(*_STUDENT_LIST_LOAD)
            .order_by(Student.full_name)
        ).all()
    data = [student_public(s, for_list=True) for s in rows]
    return {"data": data, "meta": {"page": 1, "pageSize": len(data), "total": len(data)}}


@router.get("/{student_id}")
def get_student(
    student_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    assert_student_access(db, user, student_id)
    student = db.scalar(
        select(Student)
        .where(Student.id == student_id)
        .options(
            joinedload(Student.documents),
            selectinload(Student.enrollments).joinedload(Enrollment.class_group),
        )
    )
    return {"data": student_public(student)}  # type: ignore[arg-type]


@router.patch("/{student_id}")
def update_student(
    student_id: UUID,
    dto: UpdateStudentIn,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    student = assert_student_access(db, user, student_id)
    try:
        assert_address_complete(dto)
        validate_update_consent(student, dto)
    except StudentConsentError as exc:
        raise _consent_http(exc) from exc
    except ValueError as exc:
        raise HTTPException(
            status_code=400, detail={"code": "VALIDATION_ERROR", "message": str(exc)}
        ) from exc

    if dto.cpf and dto.cpf != student.cpf:
        if db.scalar(select(Student).where(Student.cpf == dto.cpf, Student.id != student_id)):
            raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": "CPF já cadastrado"})
        student.cpf = dto.cpf

    if dto.fullName is not None:
        student.full_name = dto.fullName.strip()
    if dto.rg is not None:
        student.rg = dto.rg.strip() or None
    if dto.email is not None:
        student.email = dto.email.lower().strip()
    if dto.birthDate is not None:
        student.birth_date = dto.birthDate
    if dto.phoneE164 is not None:
        student.phone_e164 = dto.phoneE164
    if dto.altPhoneE164 is not None:
        student.alt_phone_e164 = dto.altPhoneE164
    if dto.guardianName is not None:
        student.guardian_name = dto.guardianName.strip() or None
    if dto.guardianRelationship is not None:
        student.guardian_relationship = dto.guardianRelationship.strip() or None
    if dto.guardianRg is not None:
        student.guardian_rg = dto.guardianRg.strip() or None
    if dto.guardianCpf is not None:
        student.guardian_cpf = dto.guardianCpf
    if dto.guardianPhoneE164 is not None:
        student.guardian_phone_e164 = dto.guardianPhoneE164
    if dto.courseOrWorkshop is not None:
        student.course_or_workshop = dto.courseOrWorkshop.strip() or None
    if dto.schoolShift is not None:
        student.school_shift = dto.schoolShift
    if dto.schedulePreference is not None:
        student.schedule_preference = dto.schedulePreference.strip() or None
    if dto.classLocation is not None:
        student.class_location = dto.classLocation.strip() or None
    if dto.whatsappOptIn is not None:
        student.whatsapp_opt_in = dto.whatsappOptIn
    if dto.lgpdConsent is not None:
        student.lgpd_consent = dto.lgpdConsent
    if dto.enrollmentConsent is not None:
        student.enrollment_consent = dto.enrollmentConsent
    if dto.consentSignerRole is not None:
        student.consent_signer_role = dto.consentSignerRole
    if dto.consentSignedAt is not None:
        student.consent_signed_at = dto.consentSignedAt
    if dto.consentSignedPlace is not None:
        student.consent_signed_place = dto.consentSignedPlace.strip() or None
    if dto.signerFullName is not None:
        student.signer_full_name = dto.signerFullName.strip() or None
    if dto.instituteRepresentativeName is not None:
        student.institute_representative_name = dto.instituteRepresentativeName.strip() or None
    if dto.notes is not None:
        student.notes = dto.notes
    for k, v in address_dict(dto).items():
        setattr(student, k, v)

    db.add(
        AuditLog(
            actor_user_id=UUID(user.user_id),
            action="student.update",
            entity_type="student",
            entity_id=student.id,
            meta={"studentId": str(student.id)},
        )
    )
    db.commit()
    student = db.scalar(
        select(Student)
        .where(Student.id == student_id)
        .options(joinedload(Student.documents))
    )
    return {"data": student_public(student)}  # type: ignore[arg-type]


def _doc_http(exc: StudentDocumentError) -> HTTPException:
    return HTTPException(
        status_code=400,
        detail={"code": "VALIDATION_ERROR", "message": str(exc)},
    )


@router.get("/{student_id}/documents")
def list_student_documents(
    student_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    assert_student_access(db, user, student_id)
    rows = db.scalars(
        select(StudentDocument)
        .where(StudentDocument.student_id == student_id)
        .order_by(StudentDocument.kind)
    ).all()
    data = [student_document_public(d) for d in rows]
    return {"data": data, "meta": {"page": 1, "pageSize": len(data), "total": len(data)}}


@router.post("/{student_id}/documents", status_code=201)
async def upload_student_document(
    student_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
    kind: Annotated[StudentDocumentKind, Form()],
    file: Annotated[UploadFile, File()],
):
    assert_student_access(db, user, student_id)
    try:
        data, original, content_type = await read_upload(file)
    except StudentDocumentError as exc:
        raise _doc_http(exc) from exc

    relative = relative_storage_path(student_id, kind, original)
    existing = db.scalar(
        select(StudentDocument).where(
            StudentDocument.student_id == student_id,
            StudentDocument.kind == kind,
        )
    )
    if existing:
        delete_if_exists(existing.storage_path)
        write_bytes(relative, data)
        existing.original_filename = original
        existing.content_type = content_type
        existing.storage_path = relative
        existing.size_bytes = len(data)
        existing.uploaded_by_user_id = UUID(user.user_id)
        db.add(
            AuditLog(
                actor_user_id=UUID(user.user_id),
                action="student.document.replace",
                entity_type="student_document",
                entity_id=existing.id,
                meta={"kind": kind.value, "filename": original},
            )
        )
        db.commit()
        db.refresh(existing)
        return {"data": student_document_public(existing)}

    write_bytes(relative, data)
    doc = StudentDocument(
        student_id=student_id,
        kind=kind,
        original_filename=original,
        content_type=content_type,
        storage_path=relative,
        size_bytes=len(data),
        uploaded_by_user_id=UUID(user.user_id),
    )
    db.add(doc)
    db.flush()
    db.add(
        AuditLog(
            actor_user_id=UUID(user.user_id),
            action="student.document.upload",
            entity_type="student_document",
            entity_id=doc.id,
            meta={"kind": kind.value, "label": kind_label(kind), "filename": original},
        )
    )
    db.commit()
    db.refresh(doc)
    return {"data": student_document_public(doc)}


@router.get("/{student_id}/documents/{document_id}/download")
def download_student_document(
    student_id: UUID,
    document_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[AuthUser, Depends(get_current_user)],
):
    assert_student_access(db, user, student_id)
    doc = db.scalar(
        select(StudentDocument).where(
            StudentDocument.id == document_id,
            StudentDocument.student_id == student_id,
        )
    )
    if not doc:
        raise HTTPException(
            status_code=404, detail={"code": "NOT_FOUND", "message": "Documento não encontrado"}
        )
    if not object_exists(doc.storage_path):
        raise HTTPException(
            status_code=404,
            detail={"code": "NOT_FOUND", "message": "Arquivo não encontrado no armazenamento"},
        )
    try:
        payload = open_bytes(doc.storage_path)
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail={"code": "NOT_FOUND", "message": "Arquivo não encontrado no armazenamento"},
        ) from exc
    return Response(
        content=payload,
        media_type=doc.content_type,
        headers={
            "Content-Disposition": f'attachment; filename="{doc.original_filename}"',
        },
    )
