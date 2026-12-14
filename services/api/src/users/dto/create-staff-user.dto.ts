import { Role } from '@prisma/client';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { IsBrazilianMobileE164, IsCpf } from '../../common/br/br-validators';

const STAFF_ROLES = [Role.COORDINATOR, Role.SYSTEM_ANALYST] as const;

export class CreateStaffUserDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(2)
  displayName!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsEnum(Role)
  role!: Role;

  @IsOptional()
  @IsBoolean()
  alsoTeacher?: boolean;

  @ValidateIf((o: CreateStaffUserDto) => !!o.alsoTeacher)
  @IsCpf({ message: 'CPF inválido' })
  cpf?: string;

  @ValidateIf((o: CreateStaffUserDto) => !!o.alsoTeacher)
  @IsBrazilianMobileE164({ message: 'Telefone deve ser celular BR em E.164 (+55…)' })
  phoneE164?: string;
}

export function assertStaffRole(role: Role): role is (typeof STAFF_ROLES)[number] {
  return (STAFF_ROLES as readonly Role[]).includes(role);
}
