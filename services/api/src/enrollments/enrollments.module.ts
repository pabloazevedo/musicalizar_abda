import { Module } from '@nestjs/common';
import { AccessService } from '../common/access.service';
import { EnrollmentsService } from './enrollments.service';

@Module({
  providers: [EnrollmentsService, AccessService],
  exports: [EnrollmentsService],
})
export class EnrollmentsModule {}
