from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.deps import require_staff
from app.core.rbac import AuthUser, Role
from app.core.security import hash_password
from app.db.session import get_db
from app.models import AuditLog, Teacher, User
from app.models.enums import Role as DbRole
from app.schemas.common import (
    AttachTeacherIn,
    CreateTeacherIn,
    UpdateTeacherIn,
    address_dict,
    assert_address_complete,
)
from app.services.serialize import teacher_public

router = APIRouter(prefix="/teachers", tags=["teachers"])


def _load_teacher_user(db: Session, teacher_id: UUID) -> User | None:
    return db.scalar(
        select(User)
        .where(User.id == teacher_id, User.teacher.has())
        .options(joinedload(User.teacher))
    )


def _assert_role(role: Role, actor: AuthUser) -> None:
    if role not in (Role.TEACHER, Role.COORDINATOR, Role.SYSTEM_ANALYST):
        raise HTTPException(status_code=400, detail={"code": "VALIDATION_ERROR", "message": "Papel inválido"})
    if role == Role.SYSTEM_ANALYST and actor.role != Role.SYSTEM_ANALYST:
        raise HTTPException(
            status_code=403,
            detail={"code": "FORBIDDEN", "message": "Somente Analista de Sistemas concede o papel de analista"},
        )


def _assert_can_edit(target: User, actor: AuthUser) -> None:
    if target.role == DbRole.SYSTEM_ANALYST and actor.role != Role.SYSTEM_ANALYST:
        raise HTTPException(
            status_code=403,
            detail={"code": "FORBIDDEN", "message": "Somente Analista de Sistemas altera contas de analista"},
        )


@router.post("", status_code=201)
def create_teacher(
    dto: CreateTeacherIn,
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[AuthUser, Depends(require_staff)],
):
    try:
        assert_address_complete(dto)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail={"code": "VALIDATION_ERROR", "message": str(exc)}) from exc

    role = dto.role or Role.TEACHER
    _assert_role(role, actor)
    email = dto.email.lower().strip()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": "Email already registered"})
    if db.scalar(select(Teacher).where(Teacher.cpf == dto.cpf)):
        raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": "CPF já cadastrado"})

    user = User(
        email=email,
        display_name=dto.displayName.strip(),
        password_hash=hash_password(dto.password),
        role=DbRole(role.value),
    )
    db.add(user)
    db.flush()
    teacher = Teacher(
        id=user.id,
        cpf=dto.cpf,
        phone_e164=dto.phoneE164,
        **address_dict(dto),
    )
    db.add(teacher)
    db.add(
        AuditLog(
            actor_user_id=UUID(actor.user_id),
            action="teacher.create",
            entity_type="teacher",
            entity_id=user.id,
            meta={"email": email, "cpf": dto.cpf, "role": role.value},
        )
    )
    db.commit()
    user = _load_teacher_user(db, user.id)
    return {"data": teacher_public(user)}  # type: ignore[arg-type]


@router.post("/attach", status_code=201)
def attach_teacher(
    dto: AttachTeacherIn,
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[AuthUser, Depends(require_staff)],
):
    try:
        assert_address_complete(dto)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail={"code": "VALIDATION_ERROR", "message": str(exc)}) from exc

    user = db.scalar(select(User).where(User.id == dto.userId).options(joinedload(User.teacher)))
    if not user:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Usuário não encontrado"})
    if user.teacher:
        raise HTTPException(
            status_code=409,
            detail={"code": "CONFLICT", "message": "Usuário já possui perfil de professor"},
        )
    if db.scalar(select(Teacher).where(Teacher.cpf == dto.cpf)):
        raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": "CPF já cadastrado"})

    db.add(
        Teacher(
            id=user.id,
            cpf=dto.cpf,
            phone_e164=dto.phoneE164,
            **address_dict(dto),
        )
    )
    db.add(
        AuditLog(
            actor_user_id=UUID(actor.user_id),
            action="teacher.attach",
            entity_type="teacher",
            entity_id=user.id,
            meta={"role": user.role.value},
        )
    )
    db.commit()
    user = _load_teacher_user(db, user.id)
    return {"data": teacher_public(user)}  # type: ignore[arg-type]


@router.get("")
def list_teachers(
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[AuthUser, Depends(require_staff)],
):
    users = db.scalars(
        select(User).where(User.teacher.has()).options(joinedload(User.teacher)).order_by(User.display_name)
    ).all()
    data = [teacher_public(u) for u in users]
    return {"data": data, "meta": {"page": 1, "pageSize": len(data), "total": len(data)}}


@router.get("/{teacher_id}")
def get_teacher(
    teacher_id: UUID,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[AuthUser, Depends(require_staff)],
):
    user = _load_teacher_user(db, teacher_id)
    if not user:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Teacher not found"})
    return {"data": teacher_public(user)}


@router.patch("/{teacher_id}")
def update_teacher(
    teacher_id: UUID,
    dto: UpdateTeacherIn,
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[AuthUser, Depends(require_staff)],
):
    try:
        assert_address_complete(dto)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail={"code": "VALIDATION_ERROR", "message": str(exc)}) from exc

    user = _load_teacher_user(db, teacher_id)
    if not user or not user.teacher:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Teacher not found"})
    _assert_can_edit(user, actor)

    if dto.role:
        _assert_role(dto.role, actor)
        user.role = DbRole(dto.role.value)
    if dto.displayName is not None:
        user.display_name = dto.displayName.strip()
    if dto.isActive is not None:
        user.is_active = dto.isActive
    if dto.password:
        user.password_hash = hash_password(dto.password)
    if dto.cpf:
        clash = db.scalar(select(Teacher).where(Teacher.cpf == dto.cpf, Teacher.id != teacher_id))
        if clash:
            raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": "CPF já cadastrado"})
        user.teacher.cpf = dto.cpf
    if dto.phoneE164:
        user.teacher.phone_e164 = dto.phoneE164
    for k, v in address_dict(dto).items():
        setattr(user.teacher, k, v)

    db.add(
        AuditLog(
            actor_user_id=UUID(actor.user_id),
            action="teacher.update",
            entity_type="teacher",
            entity_id=teacher_id,
        )
    )
    db.commit()
    user = _load_teacher_user(db, teacher_id)
    return {"data": teacher_public(user)}  # type: ignore[arg-type]
