import { IsDateString, IsUUID } from 'class-validator';

export class CreateEnrollmentDto {
  @IsUUID()
  studentId!: string;

  @IsDateString()
  enrolledAt!: string;
}
