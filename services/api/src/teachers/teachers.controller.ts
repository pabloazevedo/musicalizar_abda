import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateTeacherDto } from './dto/create-teacher.dto';
import { UpdateTeacherDto } from './dto/update-teacher.dto';
import { TeachersService } from './teachers.service';

@Controller('teachers')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.COORDINATOR)
export class TeachersController {
  constructor(private readonly teachers: TeachersService) {}

  @Post()
  @HttpCode(201)
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateTeacherDto) {
    this.assertCoordinator(user);
    return this.teachers.create(user, dto);
  }

  @Get()
  list(@CurrentUser() user: AuthUser) {
    this.assertCoordinator(user);
    return this.teachers.list();
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    this.assertCoordinator(user);
    return this.teachers.get(id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTeacherDto,
  ) {
    this.assertCoordinator(user);
    return this.teachers.update(user, id, dto);
  }

  private assertCoordinator(user: AuthUser) {
    if (user.role !== Role.COORDINATOR) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Coordinator only' });
    }
  }
}
