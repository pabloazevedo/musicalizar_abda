import { Role } from '@prisma/client';
import { IsEmail, IsEnum, IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';
import { BrazilianAddressFieldsDto } from '../../common/br/address.dto';
import { IsBrazilianMobileE164, IsCpf } from '../../common/br/br-validators';

export class CreateTeacherDto extends BrazilianAddressFieldsDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(2)
  displayName!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsNotEmpty()
  @IsCpf({ message: 'CPF inválido' })
  cpf!: string;

  @IsNotEmpty()
  @IsBrazilianMobileE164({ message: 'Telefone deve ser celular BR em E.164 (+55…)' })
  phoneE164!: string;

  /**
   * Papel RBAC do usuário. Padrão TEACHER.
   * Coordenador/Analista também podem ter perfil docente.
   */
  @IsOptional()
  @IsEnum(Role)
  role?: Role;
}
