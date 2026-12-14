import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { hasTeacherProfile, isStaff } from './rbac';

@Injectable()
export class AccessService {
  constructor(private readonly prisma: PrismaService) {}

  isStaff(user: AuthUser) {
    return isStaff(user);
  }

  async assertClassGroupAccess(user: AuthUser, classGroupId: string) {
    const classGroup = await this.prisma.classGroup.findUnique({ where: { id: classGroupId } });
    if (!classGroup) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Class group not found' });
    if (!isStaff(user) && classGroup.teacherId !== user.userId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'No access to this class group' });
    }
    return classGroup;
  }

  /** Criado pelo usuário OU enrollment ACTIVE em turma própria; staff vê tudo. */
  async teacherCanAccessStudent(user: AuthUser, studentId: string): Promise<boolean> {
    if (isStaff(user)) return true;
    const student = await this.prisma.student.findUnique({ where: { id: studentId } });
    if (!student) return false;
    if (student.createdByUserId === user.userId) return true;
    if (!hasTeacherProfile(user)) return false;
    const enrollment = await this.prisma.enrollment.findFirst({
      where: {
        studentId,
        status: 'ACTIVE',
        classGroup: { teacherId: user.userId },
      },
    });
    return !!enrollment;
  }

  async assertStudentAccess(user: AuthUser, studentId: string) {
    const student = await this.prisma.student.findUnique({ where: { id: studentId } });
    if (!student) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Student not found' });
    const ok = await this.teacherCanAccessStudent(user, studentId);
    if (!ok) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'No access to this student' });
    }
    return student;
  }
}
