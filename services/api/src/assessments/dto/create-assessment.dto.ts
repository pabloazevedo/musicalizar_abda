import {
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  MinLength,
} from 'class-validator';

export class CreateAssessmentDto {
  @IsUUID()
  studentId!: string;

  @IsOptional()
  @IsUUID()
  classGroupId?: string;

  @IsDateString()
  assessedAt!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  score?: number;

  @IsOptional()
  @IsString()
  rubricLabel?: string;

  @IsString()
  @MinLength(1)
  comment!: string;
}
