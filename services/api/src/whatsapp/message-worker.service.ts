import { Inject, Injectable, Logger } from '@nestjs/common';
import { MessageJobStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { FakeWhatsAppGateway, WHATSAPP_GATEWAY, WhatsAppGateway } from './whatsapp.gateway';

const MAX_ATTEMPTS = 5;
const BACKOFF_MS = [60_000, 300_000, 1_800_000, 7_200_000, 7_200_000];

@Injectable()
export class MessageWorkerService {
  private readonly logger = new Logger(MessageWorkerService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(WHATSAPP_GATEWAY) private readonly gateway: WhatsAppGateway,
  ) {}

  getFakeGateway(): FakeWhatsAppGateway | null {
    return this.gateway instanceof FakeWhatsAppGateway ? this.gateway : null;
  }

  async processBatch(limit = 20): Promise<number> {
    const jobs = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM message_jobs
      WHERE status = 'PENDING'::"MessageJobStatus"
        AND next_attempt_at <= NOW()
      ORDER BY next_attempt_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT ${limit}
    `;

    let processed = 0;
    for (const row of jobs) {
      await this.processOne(row.id);
      processed += 1;
    }
    return processed;
  }

  private async processOne(id: string) {
    const job = await this.prisma.messageJob.findUnique({ where: { id } });
    if (!job || job.status !== MessageJobStatus.PENDING) return;

    await this.prisma.messageJob.update({
      where: { id },
      data: { status: MessageJobStatus.SENDING },
    });

    const payload = job.payload as { text?: string };
    const text = payload.text ?? '';

    try {
      const result = await this.gateway.send(job.toPhoneE164, text);
      await this.prisma.messageJob.update({
        where: { id },
        data: {
          status: MessageJobStatus.SENT,
          providerMessageId: result.providerMessageId,
          attempts: job.attempts + 1,
          lastError: null,
        },
      });
    } catch (err) {
      const attempts = job.attempts + 1;
      const message = err instanceof Error ? err.message : 'unknown error';
      const failed = attempts >= MAX_ATTEMPTS;
      const delay = BACKOFF_MS[Math.min(attempts - 1, BACKOFF_MS.length - 1)];
      await this.prisma.messageJob.update({
        where: { id },
        data: {
          status: failed ? MessageJobStatus.FAILED : MessageJobStatus.PENDING,
          attempts,
          lastError: message,
          nextAttemptAt: new Date(Date.now() + delay),
        },
      });
      this.logger.warn(`Job ${id} failed attempt ${attempts}: ${message}`);
    }
  }

  async createSkippedOrPending(input: {
    noticeId: string;
    toPhoneE164: string;
    text: string;
    skip: boolean;
  }) {
    return this.prisma.messageJob.create({
      data: {
        noticeId: input.noticeId,
        toPhoneE164: input.toPhoneE164,
        payload: { text: input.text } as Prisma.InputJsonValue,
        status: input.skip ? MessageJobStatus.SKIPPED : MessageJobStatus.PENDING,
      },
    });
  }
}
