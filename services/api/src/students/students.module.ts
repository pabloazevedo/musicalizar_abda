import { Module } from '@nestjs/common';
import { AccessService } from '../common/access.service';
import { StudentsController } from './students.controller';
import { StudentsService } from './students.service';

@Module({
  controllers: [StudentsController],
  providers: [StudentsService, AccessService],
  exports: [StudentsService, AccessService],
})
export class StudentsModule {}
