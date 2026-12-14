import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { roleLabelPt } from '../common/rbac';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
      include: { teacher: { select: { id: true } } },
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Invalid credentials' });
    }
    const ok = await argon2.verify(user.passwordHash, dto.password);
    if (!ok) {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'Invalid credentials' });
    }

    const isTeacher = !!user.teacher;
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, email: user.email, role: user.role, isTeacher },
      { expiresIn: '15m' },
    );

    await this.prisma.auditLog.create({
      data: {
        actorUserId: user.id,
        action: 'auth.login',
        entityType: 'user',
        entityId: user.id,
      },
    });

    return {
      data: {
        accessToken,
        expiresIn: 900,
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          roleLabel: roleLabelPt(user.role),
          displayName: user.displayName,
          isTeacher,
        },
      },
    };
  }
}
