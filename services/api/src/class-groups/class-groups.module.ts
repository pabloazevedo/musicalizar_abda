import { Module } from '@nestjs/common';
import { AccessService } from '../common/access.service';
import { AttendanceModule } from '../attendance/attendance.module';
import { EnrollmentsModule } from '../enrollments/enrollments.module';
import { ClassGroupsController } from './class-groups.controller';
import { ClassGroupsService } from './class-groups.service';

@Module({
  imports: [EnrollmentsModule, AttendanceModule],
  controllers: [ClassGroupsController],
  providers: [ClassGroupsService, AccessService],
  exports: [ClassGroupsService],
})
export class ClassGroupsModule {}
