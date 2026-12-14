import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser } from '../auth/auth.types';
import {
  assertAddressCompleteIfStarted,
  normalizeAddressInput,
} from '../common/br/address.dto';
import { ageFromBirthDate, normalizeCpf } from '../common/br/br-validators';
import { AccessService } from '../common/access.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateStudentDto } from './dto/create-student.dto';
import { UpdateStudentDto } from './dto/update-student.dto';

@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  async create(user: AuthUser, dto: CreateStudentDto) {
    this.assertMinorGuardian(dto.birthDate, dto);
    assertAddressCompleteIfStarted(dto, BadRequestException);

    const cpf = normalizeCpf(dto.cpf);
    await this.ensureUniqueCpf(cpf);

    const address = normalizeAddressInput(dto);
    const student = await this.prisma.student.create({
      data: {
        fullName: dto.fullName.trim(),
        cpf,
        email: dto.email?.trim().toLowerCase() || null,
        birthDate: dto.birthDate ? new Date(dto.birthDate) : null,
        phoneE164: dto.phoneE164,
        guardianName: dto.guardianName?.trim() || null,
        guardianCpf: dto.guardianCpf ? normalizeCpf(dto.guardianCpf) : null,
        guardianPhoneE164: dto.guardianPhoneE164 || null,
        whatsappOptIn: dto.whatsappOptIn ?? false,
        notes: dto.notes,
        createdByUserId: user.userId,
        ...address,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        actorUserId: user.userId,
        action: 'student.create',
        entityType: 'student',
        entityId: student.id,
      },
    });
    return { data: student };
  }

  async list(user: AuthUser) {
    if (user.role === Role.COORDINATOR) {
      const data = await this.prisma.student.findMany({ orderBy: { fullName: 'asc' } });
      return { data, meta: { page: 1, pageSize: data.length, total: data.length } };
    }

    const data = await this.prisma.student.findMany({
      where: {
        OR: [
          { createdByUserId: user.userId },
          {
            enrollments: {
              some: {
                status: 'ACTIVE',
                classGroup: { teacherId: user.userId },
              },
            },
          },
        ],
      },
      orderBy: { fullName: 'asc' },
    });
    return { data, meta: { page: 1, pageSize: data.length, total: data.length } };
  }

  async get(user: AuthUser, id: string) {
    try {
      const student = await this.access.assertStudentAccess(user, id);
      return { data: student };
    } catch (e) {
      if (e instanceof NotFoundException) throw e;
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Student not found' });
    }
  }

  async update(user: AuthUser, id: string, dto: UpdateStudentDto) {
    await this.access.assertStudentAccess(user, id);
    assertAddressCompleteIfStarted(dto, BadRequestException);

    const current = await this.prisma.student.findUniqueOrThrow({ where: { id } });
    const birthDate =
      dto.birthDate === undefined
        ? current.birthDate?.toISOString().slice(0, 10)
        : dto.birthDate;
    this.assertMinorGuardian(birthDate ?? undefined, {
      guardianName: dto.guardianName ?? current.guardianName ?? undefined,
      guardianCpf: dto.guardianCpf ?? current.guardianCpf ?? undefined,
      guardianPhoneE164: dto.guardianPhoneE164 ?? current.guardianPhoneE164 ?? undefined,
    });

    if (dto.cpf) {
      const cpf = normalizeCpf(dto.cpf);
      await this.ensureUniqueCpf(cpf, id);
    }

    const address = normalizeAddressInput(dto);
    const student = await this.prisma.student.update({
      where: { id },
      data: {
        fullName: dto.fullName?.trim(),
        cpf: dto.cpf ? normalizeCpf(dto.cpf) : undefined,
        email: dto.email === undefined ? undefined : dto.email?.trim().toLowerCase() || null,
        birthDate:
          dto.birthDate === undefined
            ? undefined
            : dto.birthDate
              ? new Date(dto.birthDate)
              : null,
        phoneE164: dto.phoneE164,
        guardianName:
          dto.guardianName === undefined ? undefined : dto.guardianName?.trim() || null,
        guardianCpf:
          dto.guardianCpf === undefined
            ? undefined
            : dto.guardianCpf
              ? normalizeCpf(dto.guardianCpf)
              : null,
        guardianPhoneE164: dto.guardianPhoneE164,
        whatsappOptIn: dto.whatsappOptIn,
        notes: dto.notes,
        ...address,
      },
    });
    await this.prisma.auditLog.create({
      data: {
        actorUserId: user.userId,
        action: 'student.update',
        entityType: 'student',
        entityId: student.id,
      },
    });
    return { data: student };
  }

  private assertMinorGuardian(
    birthDate: string | undefined,
    guardian: {
      guardianName?: string | null;
      guardianCpf?: string | null;
      guardianPhoneE164?: string | null;
    },
  ) {
    if (!birthDate) return;
    if (ageFromBirthDate(birthDate) >= 18) return;
    if (!guardian.guardianName?.trim() || !guardian.guardianCpf || !guardian.guardianPhoneE164) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message:
          'Aluno menor de 18 anos exige responsável: nome, CPF e telefone WhatsApp',
      });
    }
  }

  private async ensureUniqueCpf(cpf: string, exceptId?: string) {
    const existing = await this.prisma.student.findFirst({
      where: { cpf, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    });
    if (existing) {
      throw new ConflictException({ code: 'CONFLICT', message: 'CPF já cadastrado' });
    }
  }
}
