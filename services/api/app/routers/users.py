from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.deps import require_analyst
from app.core.rbac import AuthUser, Role
from app.core.security import hash_password
from app.db.session import get_db
from app.models import AuditLog, Teacher, User
from app.models.enums import Role as DbRole
from app.schemas.common import CreateStaffUserIn, UpdateUserIn
from app.services.serialize import user_public

router = APIRouter(prefix="/users", tags=["users"])


@router.get("")
def list_users(
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[AuthUser, Depends(require_analyst)],
):
    users = db.scalars(
        select(User).options(joinedload(User.teacher)).order_by(User.role, User.display_name)
    ).all()
    data = [user_public(u) for u in users]
    return {"data": data, "meta": {"page": 1, "pageSize": len(data), "total": len(data)}}


@router.post("", status_code=201)
def create_staff(
    dto: CreateStaffUserIn,
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[AuthUser, Depends(require_analyst)],
):
    if dto.role not in (Role.COORDINATOR, Role.SYSTEM_ANALYST):
        raise HTTPException(
            status_code=400,
            detail={
                "code": "VALIDATION_ERROR",
                "message": "Use /teachers para criar professores; aqui só COORDINATOR ou SYSTEM_ANALYST",
            },
        )
    email = dto.email.lower().strip()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": "E-mail já cadastrado"})

    if dto.alsoTeacher:
        if not dto.cpf or not dto.phoneE164:
            raise HTTPException(
                status_code=400,
                detail={
                    "code": "VALIDATION_ERROR",
                    "message": "CPF e telefone são obrigatórios quando alsoTeacher=true",
                },
            )
        if db.scalar(select(Teacher).where(Teacher.cpf == dto.cpf)):
            raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": "CPF já cadastrado"})

    user = User(
        email=email,
        display_name=dto.displayName.strip(),
        password_hash=hash_password(dto.password),
        role=DbRole(dto.role.value),
    )
    db.add(user)
    db.flush()
    if dto.alsoTeacher and dto.cpf and dto.phoneE164:
        db.add(Teacher(id=user.id, cpf=dto.cpf, phone_e164=dto.phoneE164))

    db.add(
        AuditLog(
            actor_user_id=UUID(actor.user_id),
            action="user.create_staff",
            entity_type="user",
            entity_id=user.id,
            meta={"role": dto.role.value, "isTeacher": bool(dto.alsoTeacher)},
        )
    )
    db.commit()
    user = db.scalar(select(User).where(User.id == user.id).options(joinedload(User.teacher)))
    return {"data": user_public(user)}  # type: ignore[arg-type]


@router.patch("/{user_id}")
def update_user(
    user_id: UUID,
    dto: UpdateUserIn,
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[AuthUser, Depends(require_analyst)],
):
    target = db.scalar(select(User).where(User.id == user_id).options(joinedload(User.teacher)))
    if not target:
        raise HTTPException(status_code=404, detail={"code": "NOT_FOUND", "message": "Usuário não encontrado"})

    if dto.role and dto.role != Role(target.role.value):
        if dto.role not in (Role.TEACHER, Role.COORDINATOR, Role.SYSTEM_ANALYST):
            raise HTTPException(status_code=400, detail={"code": "VALIDATION_ERROR", "message": "Papel inválido"})
        if dto.role == Role.TEACHER and not target.teacher:
            raise HTTPException(
                status_code=400,
                detail={
                    "code": "VALIDATION_ERROR",
                    "message": "Para papel TEACHER, anexe perfil docente primeiro (POST /teachers/attach)",
                },
            )
        target.role = DbRole(dto.role.value)

    if actor.user_id == str(user_id) and dto.isActive is False:
        raise HTTPException(
            status_code=403,
            detail={"code": "FORBIDDEN", "message": "Não é possível desativar a própria conta"},
        )

    if dto.displayName is not None:
        target.display_name = dto.displayName.strip()
    if dto.isActive is not None:
        target.is_active = dto.isActive
    if dto.password:
        target.password_hash = hash_password(dto.password)

    db.add(
        AuditLog(
            actor_user_id=UUID(actor.user_id),
            action="user.update",
            entity_type="user",
            entity_id=target.id,
            meta={
                "role": target.role.value,
                "isActive": target.is_active,
                "isTeacher": target.teacher is not None,
            },
        )
    )
    db.commit()
    target = db.scalar(select(User).where(User.id == user_id).options(joinedload(User.teacher)))
    return {"data": user_public(target)}  # type: ignore[arg-type]
