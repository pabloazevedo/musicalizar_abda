import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser } from '../auth/auth.types';
import { AccessService } from '../common/access.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAssessmentDto } from './dto/create-assessment.dto';

@Injectable()
export class AssessmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  async create(user: AuthUser, dto: CreateAssessmentDto) {
    if (user.role === Role.TEACHER) {
      const teacher = await this.prisma.teacher.findUnique({ where: { id: user.userId } });
      if (!teacher) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Not a teacher' });
    }

    await this.access.assertStudentAccess(user, dto.studentId);
    if (dto.classGroupId) {
      await this.access.assertClassGroupAccess(user, dto.classGroupId);
    }

    const teacherId = user.role === Role.COORDINATOR ? user.userId : user.userId;
    // Coordinator creating assessment still needs a teacher id — require teacher role for create in v1
    if (user.role === Role.COORDINATOR) {
      // allow coordinator only if they also have teacher profile; else use class group's teacher
      if (dto.classGroupId) {
        const cg = await this.prisma.classGroup.findUniqueOrThrow({ where: { id: dto.classGroupId } });
        const data = await this.prisma.assessment.create({
          data: {
            studentId: dto.studentId,
            teacherId: cg.teacherId,
            classGroupId: dto.classGroupId,
            assessedAt: new Date(dto.assessedAt),
            score: dto.score,
            rubricLabel: dto.rubricLabel,
            comment: dto.comment,
          },
        });
        return { data };
      }
    }

    const data = await this.prisma.assessment.create({
      data: {
        studentId: dto.studentId,
        teacherId,
        classGroupId: dto.classGroupId,
        assessedAt: new Date(dto.assessedAt),
        score: dto.score,
        rubricLabel: dto.rubricLabel,
        comment: dto.comment,
      },
    });
    return { data };
  }

  async get(user: AuthUser, id: string) {
    const assessment = await this.prisma.assessment.findUnique({ where: { id } });
    if (!assessment) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Assessment not found' });
    if (user.role !== Role.COORDINATOR && assessment.teacherId !== user.userId) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Assessment not found' });
    }
    return { data: assessment };
  }

  async list(user: AuthUser, studentId?: string) {
    const where =
      user.role === Role.COORDINATOR
        ? { studentId: studentId || undefined }
        : { teacherId: user.userId, studentId: studentId || undefined };
    const data = await this.prisma.assessment.findMany({
      where,
      orderBy: { assessedAt: 'desc' },
    });
    return { data, meta: { page: 1, pageSize: data.length, total: data.length } };
  }
}
