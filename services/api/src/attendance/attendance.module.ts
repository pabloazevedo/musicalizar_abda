import { Module } from '@nestjs/common';
import { AccessService } from '../common/access.service';
import { AttendanceService } from './attendance.service';

@Module({
  providers: [AttendanceService, AccessService],
  exports: [AttendanceService],
})
export class AttendanceModule {}
