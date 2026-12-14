import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { AccessService } from '../common/access.service';
import { canOwnClassGroups, hasTeacherProfile, isStaff } from '../common/rbac';
import { PrismaService } from '../prisma/prisma.service';
import { CreateClassGroupDto } from './dto/create-class-group.dto';

@Injectable()
export class ClassGroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  async create(user: AuthUser, dto: CreateClassGroupDto) {
    let teacherId = dto.teacherId;

    if (teacherId) {
      if (!isStaff(user) && teacherId !== user.userId) {
        throw new ForbiddenException({
          code: 'FORBIDDEN',
          message: 'Cannot assign other teacher',
        });
      }
      const teacher = await this.prisma.teacher.findUnique({ where: { id: teacherId } });
      if (!teacher) {
        throw new ForbiddenException({
          code: 'FORBIDDEN',
          message: 'teacherId não possui perfil docente',
        });
      }
    } else if (canOwnClassGroups(user)) {
      teacherId = user.userId;
    } else if (isStaff(user)) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message:
          'Informe teacherId ou vincule um perfil de professor à sua conta para criar turma',
      });
    } else {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Perfil de professor necessário para criar turma',
      });
    }

    const data = await this.prisma.classGroup.create({
      data: {
        name: dto.name,
        instrumentOrSubject: dto.instrumentOrSubject,
        weekday: dto.weekday,
        startsAtLocal: dto.startsAtLocal,
        teacherId: teacherId!,
        createdByUserId: user.userId,
      },
    });
    return { data };
  }

  async list(user: AuthUser) {
    // Staff vê tudo; quem tem só perfil docente (ex.: TEACHER) vê as próprias.
    // Staff que também é professor continua vendo tudo (gestão).
    const where = isStaff(user)
      ? {}
      : hasTeacherProfile(user)
        ? { teacherId: user.userId, isActive: true }
        : { teacherId: user.userId, isActive: true };
    const data = await this.prisma.classGroup.findMany({
      where,
      orderBy: { name: 'asc' },
    });
    return { data, meta: { page: 1, pageSize: data.length, total: data.length } };
  }

  async get(user: AuthUser, id: string) {
    try {
      const data = await this.access.assertClassGroupAccess(user, id);
      return { data };
    } catch (e) {
      if (e instanceof NotFoundException) throw e;
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Class group not found' });
    }
  }
}
