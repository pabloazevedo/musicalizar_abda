import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { NoticeSegment, Role } from '@prisma/client';
import { AuthUser } from '../auth/auth.types';
import { AccessService } from '../common/access.service';
import { PrismaService } from '../prisma/prisma.service';
import { MessageWorkerService } from '../whatsapp/message-worker.service';
import { CreateNoticeDto } from './dto/create-notice.dto';

@Injectable()
export class NoticesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly worker: MessageWorkerService,
  ) {}

  async create(user: AuthUser, dto: CreateNoticeDto) {
    if (dto.segment === NoticeSegment.CLASS_GROUP) {
      if (!dto.classGroupId) {
        throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'classGroupId required' });
      }
      await this.access.assertClassGroupAccess(user, dto.classGroupId);
    }

    const notice = await this.prisma.notice.create({
      data: {
        createdByUserId: user.userId,
        title: dto.title,
        body: dto.body,
        segment: dto.segment,
        classGroupId: dto.classGroupId,
        scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
      },
    });

    const recipients = await this.resolveRecipients(user, dto);
    const jobs = [];
    for (const r of recipients) {
      jobs.push(
        await this.worker.createSkippedOrPending({
          noticeId: notice.id,
          toPhoneE164: r.phone,
          text: `${dto.title}\n\n${dto.body}`,
          skip: !r.optIn,
        }),
      );
    }

    await this.prisma.auditLog.create({
      data: {
        actorUserId: user.userId,
        action: 'notice.create',
        entityType: 'notice',
        entityId: notice.id,
        meta: { jobs: jobs.length },
      },
    });

    return { data: { ...notice, jobsCreated: jobs.length } };
  }

  async jobs(user: AuthUser, noticeId: string) {
    const notice = await this.prisma.notice.findUnique({ where: { id: noticeId } });
    if (!notice) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Notice not found' });
    if (user.role !== Role.COORDINATOR && notice.createdByUserId !== user.userId) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Notice not found' });
    }
    const data = await this.prisma.messageJob.findMany({ where: { noticeId } });
    return { data };
  }

  private async resolveRecipients(user: AuthUser, dto: CreateNoticeDto) {
    if (dto.segment === NoticeSegment.CLASS_GROUP && dto.classGroupId) {
      const enrollments = await this.prisma.enrollment.findMany({
        where: { classGroupId: dto.classGroupId, status: 'ACTIVE' },
        include: { student: true },
      });
      return enrollments.map((e) => ({
        phone: e.student.guardianPhoneE164 || e.student.phoneE164,
        optIn: e.student.whatsappOptIn,
      }));
    }

    if (dto.segment === NoticeSegment.MY_STUDENTS) {
      const students = await this.prisma.student.findMany({
        where:
          user.role === Role.COORDINATOR
            ? {}
            : {
                enrollments: {
                  some: { status: 'ACTIVE', classGroup: { teacherId: user.userId } },
                },
              },
      });
      return students.map((s) => ({
        phone: s.guardianPhoneE164 || s.phoneE164,
        optIn: s.whatsappOptIn,
      }));
    }

    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Segment not supported in Phase 1',
    });
  }
}
