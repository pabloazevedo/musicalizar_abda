import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser } from '../auth/auth.types';
import { AccessService } from '../common/access.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateClassGroupDto } from './dto/create-class-group.dto';

@Injectable()
export class ClassGroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  async create(user: AuthUser, dto: CreateClassGroupDto) {
    let teacherId = user.userId;
    if (user.role === Role.COORDINATOR && dto.teacherId) {
      teacherId = dto.teacherId;
    } else if (dto.teacherId && dto.teacherId !== user.userId) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Cannot assign other teacher' });
    }

    if (user.role === Role.TEACHER) {
      const teacher = await this.prisma.teacher.findUnique({ where: { id: user.userId } });
      if (!teacher) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Not a teacher' });
    }

    const data = await this.prisma.classGroup.create({
      data: {
        name: dto.name,
        instrumentOrSubject: dto.instrumentOrSubject,
        weekday: dto.weekday,
        startsAtLocal: dto.startsAtLocal,
        teacherId,
        createdByUserId: user.userId,
      },
    });
    return { data };
  }

  async list(user: AuthUser) {
    const where =
      user.role === Role.COORDINATOR ? {} : { teacherId: user.userId, isActive: true };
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
