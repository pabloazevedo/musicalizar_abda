import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import * as argon2 from 'argon2';
import { AuthUser } from '../auth/auth.types';
import {
  assertAddressCompleteIfStarted,
  normalizeAddressInput,
} from '../common/br/address.dto';
import { normalizeCpf } from '../common/br/br-validators';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTeacherDto } from './dto/create-teacher.dto';
import { UpdateTeacherDto } from './dto/update-teacher.dto';

@Injectable()
export class TeachersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(actor: AuthUser, dto: CreateTeacherDto) {
    assertAddressCompleteIfStarted(dto, BadRequestException);
    const email = dto.email.toLowerCase().trim();
    const cpf = normalizeCpf(dto.cpf);

    const existingEmail = await this.prisma.user.findUnique({ where: { email } });
    if (existingEmail) {
      throw new ConflictException({ code: 'CONFLICT', message: 'Email already registered' });
    }
    const existingCpf = await this.prisma.teacher.findUnique({ where: { cpf } });
    if (existingCpf) {
      throw new ConflictException({ code: 'CONFLICT', message: 'CPF já cadastrado' });
    }

    const passwordHash = await argon2.hash(dto.password);
    const address = normalizeAddressInput(dto);
    const user = await this.prisma.user.create({
      data: {
        email,
        displayName: dto.displayName.trim(),
        passwordHash,
        role: Role.TEACHER,
        teacher: {
          create: {
            cpf,
            phoneE164: dto.phoneE164,
            ...address,
          },
        },
      },
      include: { teacher: true },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId: actor.userId,
        action: 'teacher.create',
        entityType: 'teacher',
        entityId: user.id,
        meta: { email: user.email, cpf },
      },
    });

    return { data: this.toPublic(user) };
  }

  async list() {
    const users = await this.prisma.user.findMany({
      where: { role: Role.TEACHER },
      include: { teacher: true },
      orderBy: { displayName: 'asc' },
    });
    const data = users.map((u) => this.toPublic(u));
    return { data, meta: { page: 1, pageSize: data.length, total: data.length } };
  }

  async get(id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, role: Role.TEACHER },
      include: { teacher: true },
    });
    if (!user) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Teacher not found' });
    return { data: this.toPublic(user) };
  }

  async update(actor: AuthUser, id: string, dto: UpdateTeacherDto) {
    assertAddressCompleteIfStarted(dto, BadRequestException);
    const user = await this.prisma.user.findFirst({
      where: { id, role: Role.TEACHER },
      include: { teacher: true },
    });
    if (!user) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Teacher not found' });

    if (dto.cpf) {
      const cpf = normalizeCpf(dto.cpf);
      const clash = await this.prisma.teacher.findFirst({
        where: { cpf, NOT: { id } },
      });
      if (clash) {
        throw new ConflictException({ code: 'CONFLICT', message: 'CPF já cadastrado' });
      }
    }

    const passwordHash = dto.password ? await argon2.hash(dto.password) : undefined;
    const address = normalizeAddressInput(dto);

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        displayName: dto.displayName?.trim(),
        isActive: dto.isActive,
        passwordHash,
        teacher: {
          update: {
            cpf: dto.cpf ? normalizeCpf(dto.cpf) : undefined,
            phoneE164: dto.phoneE164,
            ...address,
          },
        },
      },
      include: { teacher: true },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId: actor.userId,
        action: 'teacher.update',
        entityType: 'teacher',
        entityId: id,
      },
    });

    return { data: this.toPublic(updated) };
  }

  private toPublic(user: {
    id: string;
    email: string;
    displayName: string;
    role: Role;
    isActive: boolean;
    createdAt: Date;
    teacher: {
      cpf: string;
      phoneE164: string;
      cep: string | null;
      addressStreet: string | null;
      addressNumber: string | null;
      addressComplement: string | null;
      addressNeighborhood: string | null;
      addressCity: string | null;
      addressUf: string | null;
    } | null;
  }) {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      isActive: user.isActive,
      cpf: user.teacher?.cpf ?? null,
      phoneE164: user.teacher?.phoneE164 ?? null,
      cep: user.teacher?.cep ?? null,
      addressStreet: user.teacher?.addressStreet ?? null,
      addressNumber: user.teacher?.addressNumber ?? null,
      addressComplement: user.teacher?.addressComplement ?? null,
      addressNeighborhood: user.teacher?.addressNeighborhood ?? null,
      addressCity: user.teacher?.addressCity ?? null,
      addressUf: user.teacher?.addressUf ?? null,
      createdAt: user.createdAt,
    };
  }
}
