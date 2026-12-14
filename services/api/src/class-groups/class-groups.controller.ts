import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ClassGroupsService } from './class-groups.service';
import { CreateClassGroupDto } from './dto/create-class-group.dto';
import { EnrollmentsService } from '../enrollments/enrollments.service';
import { CreateEnrollmentDto } from '../enrollments/dto/create-enrollment.dto';
import { UpdateEnrollmentDto } from '../enrollments/dto/update-enrollment.dto';
import { AttendanceService } from '../attendance/attendance.service';
import { CreateAttendanceSessionDto } from '../attendance/dto/create-attendance-session.dto';

@Controller()
@UseGuards(JwtAuthGuard)
export class ClassGroupsController {
  constructor(
    private readonly classGroups: ClassGroupsService,
    private readonly enrollments: EnrollmentsService,
    private readonly attendance: AttendanceService,
  ) {}

  @Post('class-groups')
  @HttpCode(201)
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateClassGroupDto) {
    return this.classGroups.create(user, dto);
  }

  @Get('class-groups')
  list(@CurrentUser() user: AuthUser) {
    return this.classGroups.list(user);
  }

  @Get('class-groups/:id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.classGroups.get(user, id);
  }

  @Get('class-groups/:id/enrollments')
  listEnrollments(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.enrollments.listForClass(user, id);
  }

  @Post('class-groups/:id/enrollments')
  @HttpCode(201)
  enroll(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateEnrollmentDto,
  ) {
    return this.enrollments.enroll(user, id, dto);
  }

  @Patch('enrollments/:enrollmentId')
  updateEnrollment(
    @CurrentUser() user: AuthUser,
    @Param('enrollmentId', ParseUUIDPipe) enrollmentId: string,
    @Body() dto: UpdateEnrollmentDto,
  ) {
    return this.enrollments.update(user, enrollmentId, dto);
  }

  @Get('class-groups/:id/attendance-sessions')
  listAttendance(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.attendance.listSessions(user, id, from, to);
  }

  @Post('class-groups/:id/attendance-sessions')
  @HttpCode(201)
  attendanceSession(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateAttendanceSessionDto,
  ) {
    return this.attendance.createSession(user, id, dto);
  }
}
