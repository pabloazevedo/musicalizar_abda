import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { AccessService } from '../common/access.service';
import { hasTeacherProfile, isStaff } from '../common/rbac';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAssessmentDto } from './dto/create-assessment.dto';

@Injectable()
export class AssessmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  async create(user: AuthUser, dto: CreateAssessmentDto) {
    await this.access.assertStudentAccess(user, dto.studentId);
    if (dto.classGroupId) {
      await this.access.assertClassGroupAccess(user, dto.classGroupId);
    }

    let teacherId = user.userId;

    if (isStaff(user) && !hasTeacherProfile(user)) {
      if (!dto.classGroupId) {
        throw new ForbiddenException({
          code: 'FORBIDDEN',
          message: 'Informe classGroupId para atribuir o professor da avaliação',
        });
      }
      const cg = await this.prisma.classGroup.findUniqueOrThrow({
        where: { id: dto.classGroupId },
      });
      teacherId = cg.teacherId;
    } else if (hasTeacherProfile(user)) {
      teacherId = user.userId;
    } else {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Perfil de professor necessário para avaliar',
      });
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
    if (!assessment) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Assessment not found' });
    }
    if (!isStaff(user) && assessment.teacherId !== user.userId) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Assessment not found' });
    }
    return { data: assessment };
  }

  async list(user: AuthUser, studentId?: string) {
    const where = isStaff(user)
      ? { studentId: studentId || undefined }
      : { teacherId: user.userId, studentId: studentId || undefined };
    const data = await this.prisma.assessment.findMany({
      where,
      orderBy: { assessedAt: 'desc' },
    });
    return { data, meta: { page: 1, pageSize: data.length, total: data.length } };
  }
}
