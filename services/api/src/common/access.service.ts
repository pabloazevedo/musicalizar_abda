import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AccessService {
  constructor(private readonly prisma: PrismaService) {}

  isCoordinator(user: AuthUser) {
    return user.role === Role.COORDINATOR;
  }

  async assertClassGroupAccess(user: AuthUser, classGroupId: string) {
    const classGroup = await this.prisma.classGroup.findUnique({ where: { id: classGroupId } });
    if (!classGroup) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Class group not found' });
    if (!this.isCoordinator(user) && classGroup.teacherId !== user.userId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'No access to this class group' });
    }
    return classGroup;
  }

  /** Fase 2: criado pelo professor OU enrollment ACTIVE em turma própria. */
  async teacherCanAccessStudent(user: AuthUser, studentId: string): Promise<boolean> {
    if (this.isCoordinator(user)) return true;
    const student = await this.prisma.student.findUnique({ where: { id: studentId } });
    if (!student) return false;
    if (student.createdByUserId === user.userId) return true;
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
