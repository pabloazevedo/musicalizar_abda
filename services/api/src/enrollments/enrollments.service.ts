import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { AccessService } from '../common/access.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEnrollmentDto } from './dto/create-enrollment.dto';
import { UpdateEnrollmentDto } from './dto/update-enrollment.dto';

@Injectable()
export class EnrollmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  async enroll(user: AuthUser, classGroupId: string, dto: CreateEnrollmentDto) {
    await this.access.assertClassGroupAccess(user, classGroupId);
    const student = await this.prisma.student.findUnique({ where: { id: dto.studentId } });
    if (!student) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Student not found' });
    }

    const existing = await this.prisma.enrollment.findFirst({
      where: {
        classGroupId,
        studentId: dto.studentId,
        status: 'ACTIVE',
      },
    });
    if (existing) {
      throw new ConflictException({ code: 'CONFLICT', message: 'Active enrollment already exists' });
    }

    const data = await this.prisma.enrollment.create({
      data: {
        classGroupId,
        studentId: dto.studentId,
        enrolledAt: new Date(dto.enrolledAt),
        status: 'ACTIVE',
      },
      include: { student: true },
    });
    return { data };
  }

  async listForClass(user: AuthUser, classGroupId: string) {
    await this.access.assertClassGroupAccess(user, classGroupId);
    const data = await this.prisma.enrollment.findMany({
      where: { classGroupId },
      include: { student: true },
      orderBy: { enrolledAt: 'desc' },
    });
    return { data, meta: { page: 1, pageSize: data.length, total: data.length } };
  }

  async update(user: AuthUser, enrollmentId: string, dto: UpdateEnrollmentDto) {
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { id: enrollmentId },
      include: { classGroup: true },
    });
    if (!enrollment) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Enrollment not found' });
    }
    await this.access.assertClassGroupAccess(user, enrollment.classGroupId);

    const data = await this.prisma.enrollment.update({
      where: { id: enrollmentId },
      data: {
        status: dto.status,
        endedAt: dto.endedAt
          ? new Date(dto.endedAt)
          : dto.status === 'ENDED'
            ? new Date()
            : enrollment.endedAt,
      },
      include: { student: true },
    });
    return { data };
  }
}
