import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import * as argon2 from 'argon2';
import { AuthUser } from '../auth/auth.types';
import { normalizeCpf } from '../common/br/br-validators';
import { canManageUsers, isSystemAnalyst, roleLabelPt } from '../common/rbac';
import { PrismaService } from '../prisma/prisma.service';
import { assertStaffRole, CreateStaffUserDto } from './dto/create-staff-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(actor: AuthUser) {
    this.assertUserAdmin(actor);
    const data = await this.prisma.user.findMany({
      orderBy: [{ role: 'asc' }, { displayName: 'asc' }],
      include: { teacher: { select: { id: true } } },
    });
    return {
      data: data.map((u) => ({
        id: u.id,
        email: u.email,
        displayName: u.displayName,
        role: u.role,
        roleLabel: roleLabelPt(u.role),
        isTeacher: !!u.teacher,
        isActive: u.isActive,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
      })),
      meta: { page: 1, pageSize: data.length, total: data.length },
    };
  }

  async createStaff(actor: AuthUser, dto: CreateStaffUserDto) {
    this.assertUserAdmin(actor);
    if (!assertStaffRole(dto.role)) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Use /teachers para criar professores; aqui só COORDINATOR ou SYSTEM_ANALYST',
      });
    }

    const email = dto.email.trim().toLowerCase();
    const exists = await this.prisma.user.findUnique({ where: { email } });
    if (exists) {
      throw new ConflictException({ code: 'CONFLICT', message: 'E-mail já cadastrado' });
    }

    if (dto.alsoTeacher) {
      if (!dto.cpf || !dto.phoneE164) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: 'CPF e telefone são obrigatórios quando alsoTeacher=true',
        });
      }
      const cpf = normalizeCpf(dto.cpf);
      const cpfClash = await this.prisma.teacher.findUnique({ where: { cpf } });
      if (cpfClash) {
        throw new ConflictException({ code: 'CONFLICT', message: 'CPF já cadastrado' });
      }
    }

    const passwordHash = await argon2.hash(dto.password);
    const user = await this.prisma.user.create({
      data: {
        email,
        displayName: dto.displayName.trim(),
        passwordHash,
        role: dto.role,
        ...(dto.alsoTeacher && dto.cpf && dto.phoneE164
          ? {
              teacher: {
                create: {
                  cpf: normalizeCpf(dto.cpf),
                  phoneE164: dto.phoneE164,
                },
              },
            }
          : {}),
      },
      include: { teacher: { select: { id: true } } },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId: actor.userId,
        action: 'user.create_staff',
        entityType: 'user',
        entityId: user.id,
        meta: { role: user.role, isTeacher: !!user.teacher },
      },
    });

    return {
      data: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        roleLabel: roleLabelPt(user.role),
        isTeacher: !!user.teacher,
        isActive: user.isActive,
        createdAt: user.createdAt,
      },
    };
  }

  async update(actor: AuthUser, id: string, dto: UpdateUserDto) {
    this.assertUserAdmin(actor);
    const target = await this.prisma.user.findUnique({
      where: { id },
      include: { teacher: { select: { id: true } } },
    });
    if (!target) {
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Usuário não encontrado' });
    }

    if (dto.role && dto.role !== target.role) {
      if (
        dto.role !== Role.TEACHER &&
        dto.role !== Role.COORDINATOR &&
        dto.role !== Role.SYSTEM_ANALYST
      ) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: 'Papel inválido',
        });
      }
      if (dto.role === Role.TEACHER && !target.teacher) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message:
            'Para papel TEACHER, anexe perfil docente primeiro (POST /teachers/attach)',
        });
      }
      // Perfil Teacher permanece ao mudar papel (ex.: professor → coordenador).
    }

    if (actor.userId === id && dto.isActive === false) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Não é possível desativar a própria conta',
      });
    }

    const passwordHash = dto.password ? await argon2.hash(dto.password) : undefined;
    const user = await this.prisma.user.update({
      where: { id },
      data: {
        displayName: dto.displayName?.trim(),
        isActive: dto.isActive,
        role: dto.role,
        passwordHash,
      },
      include: { teacher: { select: { id: true } } },
    });

    await this.prisma.auditLog.create({
      data: {
        actorUserId: actor.userId,
        action: 'user.update',
        entityType: 'user',
        entityId: user.id,
        meta: {
          role: user.role,
          isActive: user.isActive,
          isTeacher: !!user.teacher,
        },
      },
    });

    return {
      data: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        roleLabel: roleLabelPt(user.role),
        isTeacher: !!user.teacher,
        isActive: user.isActive,
        updatedAt: user.updatedAt,
      },
    };
  }

  private assertUserAdmin(actor: AuthUser) {
    if (!canManageUsers(actor) || !isSystemAnalyst(actor)) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Somente Analista de Sistemas gerencia usuários',
      });
    }
  }
}
