from dataclasses import dataclass
from enum import StrEnum


class Role(StrEnum):
    COORDINATOR = "COORDINATOR"
    TEACHER = "TEACHER"
    SYSTEM_ANALYST = "SYSTEM_ANALYST"


@dataclass
class AuthUser:
    user_id: str
    email: str
    display_name: str
    role: Role
    is_teacher: bool


def role_label_pt(role: Role | str) -> str:
    mapping = {
        Role.COORDINATOR: "Coordenador",
        Role.TEACHER: "Professor",
        Role.SYSTEM_ANALYST: "Analista de Sistemas",
    }
    return mapping.get(Role(role), str(role))


def is_teacher_role(user: AuthUser) -> bool:
    return user.role == Role.TEACHER


def is_system_analyst(user: AuthUser) -> bool:
    return user.role == Role.SYSTEM_ANALYST


def is_staff(user: AuthUser) -> bool:
    return user.role in (Role.COORDINATOR, Role.SYSTEM_ANALYST)


def has_teacher_profile(user: AuthUser) -> bool:
    return bool(user.is_teacher)


def can_own_class_groups(user: AuthUser) -> bool:
    return has_teacher_profile(user)


def can_manage_teachers(user: AuthUser) -> bool:
    return is_staff(user)


def can_manage_users(user: AuthUser) -> bool:
    return is_system_analyst(user)
