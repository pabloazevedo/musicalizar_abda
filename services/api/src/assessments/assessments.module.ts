import { Module } from '@nestjs/common';
import { AccessService } from '../common/access.service';
import { AssessmentsController } from './assessments.controller';
import { AssessmentsService } from './assessments.service';

@Module({
  controllers: [AssessmentsController],
  providers: [AssessmentsService, AccessService],
})
export class AssessmentsModule {}
