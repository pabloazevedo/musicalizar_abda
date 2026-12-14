import { BadRequestException, Injectable } from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { AccessService } from '../common/access.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAttendanceSessionDto } from './dto/create-attendance-session.dto';

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  async createSession(user: AuthUser, classGroupId: string, dto: CreateAttendanceSessionDto) {
    await this.access.assertClassGroupAccess(user, classGroupId);

    const activeIds = new Set(
      (
        await this.prisma.enrollment.findMany({
          where: { classGroupId, status: 'ACTIVE' },
          select: { studentId: true },
        })
      ).map((e) => e.studentId),
    );

    for (const record of dto.records) {
      if (!activeIds.has(record.studentId)) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: `Student ${record.studentId} is not actively enrolled`,
        });
      }
    }

    const sessionDate = new Date(dto.sessionDate);
    const existing = await this.prisma.attendanceSession.findUnique({
      where: {
        classGroupId_sessionDate: { classGroupId, sessionDate },
      },
    });

    const session = existing
      ? await this.prisma.$transaction(async (tx) => {
          await tx.attendanceSession.update({
            where: { id: existing.id },
            data: { notes: dto.notes ?? null },
          });

          for (const record of dto.records) {
            await tx.attendanceRecord.upsert({
              where: {
                sessionId_studentId: {
                  sessionId: existing.id,
                  studentId: record.studentId,
                },
              },
              create: {
                sessionId: existing.id,
                studentId: record.studentId,
                status: record.status,
                notes: record.notes?.trim() ? record.notes.trim() : null,
              },
              update: {
                status: record.status,
                notes: record.notes?.trim() ? record.notes.trim() : null,
              },
            });
          }

          return tx.attendanceSession.findUniqueOrThrow({
            where: { id: existing.id },
            include: { records: true },
          });
        })
      : await this.prisma.attendanceSession.create({
          data: {
            classGroupId,
            sessionDate,
            notes: dto.notes?.trim() ? dto.notes.trim() : null,
            createdByUserId: user.userId,
            records: {
              create: dto.records.map((r) => ({
                studentId: r.studentId,
                status: r.status,
                notes: r.notes?.trim() ? r.notes.trim() : null,
              })),
            },
          },
          include: { records: true },
        });

    return { data: session };
  }

  async listSessions(user: AuthUser, classGroupId: string, from?: string, to?: string) {
    await this.access.assertClassGroupAccess(user, classGroupId);
    const data = await this.prisma.attendanceSession.findMany({
      where: {
        classGroupId,
        sessionDate: {
          gte: from ? new Date(from) : undefined,
          lte: to ? new Date(to) : undefined,
        },
      },
      include: { records: true },
      orderBy: { sessionDate: 'desc' },
    });
    return { data, meta: { page: 1, pageSize: data.length, total: data.length } };
  }
}
