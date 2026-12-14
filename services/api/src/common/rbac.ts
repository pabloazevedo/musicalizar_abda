import { Role } from '@prisma/client';
import { AuthUser } from '../auth/auth.types';

/**
 * Matriz RBAC Musicalizar - Abda
 *
 * Papel (role) e perfil docente (Teacher) são ortogonais:
 * - COORDINATOR / SYSTEM_ANALYST / TEACHER = autorização
 * - Teacher profile = pode ser dono de turma (qualquer papel pode ter ou não)
 */
export const RBAC = {
  staffRoles: [Role.COORDINATOR, Role.SYSTEM_ANALYST] as const,
  teacherManageRoles: [Role.COORDINATOR, Role.SYSTEM_ANALYST] as const,
  userAdminRoles: [Role.SYSTEM_ANALYST] as const,
  academicWriteRoles: [Role.COORDINATOR, Role.TEACHER, Role.SYSTEM_ANALYST] as const,
  assignableRoles: [Role.COORDINATOR, Role.TEACHER, Role.SYSTEM_ANALYST] as const,
} as const;

export function isCoordinator(user: AuthUser | { role: Role }) {
  return user.role === Role.COORDINATOR;
}

export function isTeacherRole(user: AuthUser | { role: Role }) {
  return user.role === Role.TEACHER;
}

/** @deprecated use isTeacherRole — “ser professor” = perfil docente (isTeacher). */
export function isTeacher(user: AuthUser | { role: Role }) {
  return isTeacherRole(user);
}

export function isSystemAnalyst(user: AuthUser | { role: Role }) {
  return user.role === Role.SYSTEM_ANALYST;
}

/** Coordenação ou Analista — acesso acadêmico global. */
export function isStaff(user: AuthUser | { role: Role }) {
  return user.role === Role.COORDINATOR || user.role === Role.SYSTEM_ANALYST;
}

export function hasTeacherProfile(user: AuthUser) {
  return !!user.isTeacher;
}

/** Pode figurar como teacherId de turma. */
export function canOwnClassGroups(user: AuthUser) {
  return hasTeacherProfile(user);
}

export function canManageTeachers(user: AuthUser | { role: Role }) {
  return isStaff(user);
}

export function canManageUsers(user: AuthUser | { role: Role }) {
  return isSystemAnalyst(user);
}

export function roleLabelPt(role: Role | string): string {
  switch (role) {
    case Role.COORDINATOR:
      return 'Coordenador';
    case Role.TEACHER:
      return 'Professor';
    case Role.SYSTEM_ANALYST:
      return 'Analista de Sistemas';
    default:
      return String(role);
  }
}
