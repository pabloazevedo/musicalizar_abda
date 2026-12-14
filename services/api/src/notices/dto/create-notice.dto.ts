import { NoticeSegment } from '@prisma/client';
import { IsDateString, IsEnum, IsOptional, IsString, IsUUID, MinLength, ValidateIf } from 'class-validator';

export class CreateNoticeDto {
  @IsString()
  @MinLength(2)
  title!: string;

  @IsString()
  @MinLength(1)
  body!: string;

  @IsEnum(NoticeSegment)
  segment!: NoticeSegment;

  @ValidateIf((o: CreateNoticeDto) => o.segment === NoticeSegment.CLASS_GROUP)
  @IsUUID()
  classGroupId?: string;

  @IsOptional()
  @IsDateString()
  scheduledAt?: string;
}
