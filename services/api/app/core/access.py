from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.rbac import AuthUser, has_teacher_profile, is_staff
from app.models import ClassGroup, Enrollment, EnrollmentStatus, Student


def assert_class_group_access(db: Session, user: AuthUser, class_group_id: UUID) -> ClassGroup:
    cg = db.get(ClassGroup, class_group_id)
    if not cg:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Class group not found"})
    if not is_staff(user) and str(cg.teacher_id) != user.user_id:
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "No access to this class group"})
    return cg


def teacher_can_access_student(db: Session, user: AuthUser, student_id: UUID) -> bool:
    if is_staff(user):
        return True
    student = db.get(Student, student_id)
    if not student:
        return False
    if str(student.created_by_user_id) == user.user_id:
        return True
    if not has_teacher_profile(user):
        return False
    enrollment = db.scalar(
        select(Enrollment).where(
            Enrollment.student_id == student_id,
            Enrollment.status == EnrollmentStatus.ACTIVE,
            Enrollment.class_group.has(teacher_id=UUID(user.user_id)),
        )
    )
    return enrollment is not None


def assert_student_access(db: Session, user: AuthUser, student_id: UUID) -> Student:
    student = db.get(Student, student_id)
    if not student:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Student not found"})
    if not teacher_can_access_student(db, user, student_id):
        raise HTTPException(status_code=403, detail={"code": "FORBIDDEN", "message": "No access to this student"})
    return student
