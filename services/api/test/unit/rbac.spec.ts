import { Role } from '@prisma/client';
import {
  canManageTeachers,
  canManageUsers,
  canOwnClassGroups,
  hasTeacherProfile,
  isStaff,
  isSystemAnalyst,
  isTeacherRole,
  roleLabelPt,
} from '../../src/common/rbac';
import { AuthUser } from '../../src/auth/auth.types';

function user(partial: Partial<AuthUser> & { role: Role }): AuthUser {
  return {
    userId: partial.userId ?? 'u1',
    email: partial.email ?? 'a@b.c',
    displayName: partial.displayName ?? 'Test',
    role: partial.role,
    isTeacher: partial.isTeacher ?? false,
  };
}

describe('RBAC matrix', () => {
  it('labels roles in Portuguese', () => {
    expect(roleLabelPt(Role.COORDINATOR)).toBe('Coordenador');
    expect(roleLabelPt(Role.TEACHER)).toBe('Professor');
    expect(roleLabelPt(Role.SYSTEM_ANALYST)).toBe('Analista de Sistemas');
  });

  it('staff includes coordinator and analyst', () => {
    expect(isStaff({ role: Role.COORDINATOR })).toBe(true);
    expect(isStaff({ role: Role.SYSTEM_ANALYST })).toBe(true);
    expect(isStaff({ role: Role.TEACHER })).toBe(false);
  });

  it('teacher management for staff only', () => {
    expect(canManageTeachers({ role: Role.COORDINATOR })).toBe(true);
    expect(canManageTeachers({ role: Role.SYSTEM_ANALYST })).toBe(true);
    expect(canManageTeachers({ role: Role.TEACHER })).toBe(false);
  });

  it('user admin is analyst-only', () => {
    expect(canManageUsers({ role: Role.SYSTEM_ANALYST })).toBe(true);
    expect(isSystemAnalyst({ role: Role.SYSTEM_ANALYST })).toBe(true);
    expect(canManageUsers({ role: Role.COORDINATOR })).toBe(false);
    expect(canManageUsers({ role: Role.TEACHER })).toBe(false);
  });

  it('teacher profile is orthogonal to role', () => {
    expect(isTeacherRole(user({ role: Role.TEACHER, isTeacher: true }))).toBe(true);
    expect(isTeacherRole(user({ role: Role.COORDINATOR, isTeacher: true }))).toBe(false);

    expect(hasTeacherProfile(user({ role: Role.TEACHER, isTeacher: true }))).toBe(true);
    expect(hasTeacherProfile(user({ role: Role.COORDINATOR, isTeacher: true }))).toBe(true);
    expect(hasTeacherProfile(user({ role: Role.SYSTEM_ANALYST, isTeacher: false }))).toBe(
      false,
    );

    expect(canOwnClassGroups(user({ role: Role.COORDINATOR, isTeacher: true }))).toBe(true);
    expect(canOwnClassGroups(user({ role: Role.TEACHER, isTeacher: false }))).toBe(false);
    expect(canOwnClassGroups(user({ role: Role.SYSTEM_ANALYST, isTeacher: true }))).toBe(true);
  });
});
