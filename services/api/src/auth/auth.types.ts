import { Role } from '@prisma/client';

export type AuthUser = {
  userId: string;
  email: string;
  role: Role;
  displayName: string;
  /** Possui perfil docente (pode ser dono de turma), independente do papel RBAC. */
  isTeacher: boolean;
};
