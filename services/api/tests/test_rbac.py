import pytest

from app.core.rbac import (
    AuthUser,
    Role,
    can_manage_teachers,
    can_manage_users,
    can_own_class_groups,
    has_teacher_profile,
    is_staff,
    is_system_analyst,
    is_teacher_role,
    role_label_pt,
)

pytestmark = pytest.mark.unit


def user(role: Role, is_teacher: bool = False) -> AuthUser:
    return AuthUser(
        user_id="u1",
        email="a@b.c",
        display_name="Test",
        role=role,
        is_teacher=is_teacher,
    )


def test_labels():
    assert role_label_pt(Role.COORDINATOR) == "Coordenador"
    assert role_label_pt(Role.TEACHER) == "Professor"
    assert role_label_pt(Role.SYSTEM_ANALYST) == "Analista de Sistemas"


def test_staff():
    assert is_staff(user(Role.COORDINATOR))
    assert is_staff(user(Role.SYSTEM_ANALYST))
    assert not is_staff(user(Role.TEACHER))


def test_teacher_management():
    assert can_manage_teachers(user(Role.COORDINATOR))
    assert can_manage_teachers(user(Role.SYSTEM_ANALYST))
    assert not can_manage_teachers(user(Role.TEACHER))


def test_user_admin():
    assert can_manage_users(user(Role.SYSTEM_ANALYST))
    assert is_system_analyst(user(Role.SYSTEM_ANALYST))
    assert not can_manage_users(user(Role.COORDINATOR))


def test_teacher_profile_orthogonal():
    assert is_teacher_role(user(Role.TEACHER, True))
    assert not is_teacher_role(user(Role.COORDINATOR, True))
    assert has_teacher_profile(user(Role.COORDINATOR, True))
    assert not has_teacher_profile(user(Role.SYSTEM_ANALYST, False))
    assert can_own_class_groups(user(Role.COORDINATOR, True))
    assert not can_own_class_groups(user(Role.TEACHER, False))
