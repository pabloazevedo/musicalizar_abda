from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.deps import require_staff
from app.core.rbac import AuthUser, Role
from app.core.security import hash_password
from app.db.session import get_db
from app.models import AuditLog, ClassGroup, Teacher, User
from app.models.enums import Role as DbRole
from app.schemas.common import (
    AttachTeacherIn,
    CreateTeacherIn,
    UpdateTeacherIn,
    address_dict,
    assert_address_complete,
)
from app.services.audit import write_audit
from app.services.serialize import class_group_public, teacher_public, user_public

router = APIRouter(prefix="/teachers", tags=["teachers"])

ADDRESS_FIELDS = {
    "cep": "cep",
    "addressStreet": "address_street",
    "addressNumber": "address_number",
    "addressComplement": "address_complement",
    "addressNeighborhood": "address_neighborhood",
    "addressCity": "address_city",
    "addressUf": "address_uf",
}


def _error(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message})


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
        raise HTTPException(status_code=409, detail={"code": "CONFLICT", "message": "E-mail já cadastrado"})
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
            meta={"email": email, "role": role.value},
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
    # CPF, celular e endereço só em GET /teachers/:id
    data = [user_public(u, is_teacher=True) for u in users]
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


def _address_changes(dto: UpdateTeacherIn) -> dict:
    if dto.cep:
        return address_dict(dto)
    if any(getattr(dto, field) for field in ADDRESS_FIELDS):
        raise _error(400, "VALIDATION_ERROR", "Endereço incompleto: informe o CEP")
    if "cep" in dto.model_fields_set:
        return dict.fromkeys(ADDRESS_FIELDS.values())
    return {}


def _transfer_target(db: Session, dto: UpdateTeacherIn, teacher_id: UUID) -> UUID | None:
    target_id = dto.transferClassesTo
    if target_id is None:
        return None
    if dto.isActive is not False:
        raise _error(400, "VALIDATION_ERROR", "A transferência de turmas só vale ao desativar o professor")
    target = _load_teacher_user(db, target_id)
    if target_id == teacher_id or not target or not target.is_active:
        raise _error(400, "VALIDATION_ERROR", "Escolha outro professor ativo para receber as turmas")
    return target_id


def _transfer_classes(db: Session, actor: AuthUser, from_id: UUID, to_id: UUID) -> list[str]:
    groups = db.scalars(
        select(ClassGroup).where(ClassGroup.teacher_id == from_id, ClassGroup.is_active.is_(True))
    ).all()
    for cg in groups:
        before = class_group_public(cg)
        cg.teacher_id = to_id
        write_audit(
            db,
            actor_user_id=actor.user_id,
            action="class_group.update",
            entity_type="class_group",
            entity_id=cg.id,
            meta={"before": before, "after": class_group_public(cg)},
        )
    return [str(cg.id) for cg in groups]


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
    teacher = user.teacher

    if dto.role:
        _assert_role(dto.role, actor)
    if actor.user_id == str(teacher_id) and dto.isActive is False:
        raise _error(403, "FORBIDDEN", "Não é possível desativar a própria conta")
    if dto.cpf and dto.cpf != teacher.cpf:
        if db.scalar(select(Teacher.id).where(Teacher.cpf == dto.cpf, Teacher.id != teacher_id)):
            raise _error(409, "CONFLICT", "CPF já cadastrado")
    address = _address_changes(dto)
    new_owner = _transfer_target(db, dto, teacher_id)

    changed: list[str] = []
    meta: dict = {"changedFields": changed}

    def apply(obj: object, attr: str, field: str, value: object) -> None:
        if getattr(obj, attr) != value:
            setattr(obj, attr, value)
            changed.append(field)

    if dto.role and dto.role.value != user.role.value:
        meta["role"] = {"before": user.role.value, "after": dto.role.value}
        apply(user, "role", "role", DbRole(dto.role.value))
    if dto.isActive is not None and dto.isActive != user.is_active:
        meta["isActive"] = {"before": user.is_active, "after": dto.isActive}
        apply(user, "is_active", "isActive", dto.isActive)
    if dto.displayName is not None:
        apply(user, "display_name", "displayName", dto.displayName)
    if dto.password:
        user.password_hash = hash_password(dto.password)
        changed.append("password")
    if dto.cpf:
        apply(teacher, "cpf", "cpf", dto.cpf)
    if dto.phoneE164:
        apply(teacher, "phone_e164", "phoneE164", dto.phoneE164)
    for field, attr in ADDRESS_FIELDS.items():
        if attr in address:
            apply(teacher, attr, field, address[attr])

    if new_owner is not None:
        meta["classesTransferred"] = _transfer_classes(db, actor, teacher_id, new_owner)

    if changed or meta.get("classesTransferred"):
        write_audit(
            db,
            actor_user_id=actor.user_id,
            action="teacher.update",
            entity_type="teacher",
            entity_id=teacher_id,
            meta=meta,
        )
    db.commit()
    user = _load_teacher_user(db, teacher_id)
    return {"data": teacher_public(user)}  # type: ignore[arg-type]
