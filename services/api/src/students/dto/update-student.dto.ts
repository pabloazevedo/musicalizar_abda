import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { BrazilianAddressFieldsDto } from '../../common/br/address.dto';
import { IsBrazilianMobileE164, IsCpf } from '../../common/br/br-validators';

export class UpdateStudentDto extends BrazilianAddressFieldsDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  fullName?: string;

  @IsOptional()
  @IsCpf({ message: 'CPF do aluno inválido' })
  cpf?: string;

  @IsOptional()
  @IsEmail()
  email?: string | null;

  @IsOptional()
  @IsDateString()
  birthDate?: string | null;

  @IsOptional()
  @IsBrazilianMobileE164({ message: 'Telefone deve ser celular BR em E.164 (+55…)' })
  phoneE164?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  guardianName?: string | null;

  @IsOptional()
  @IsCpf({ message: 'CPF do responsável inválido' })
  guardianCpf?: string | null;

  @IsOptional()
  @IsBrazilianMobileE164({ message: 'Telefone do responsável inválido' })
  guardianPhoneE164?: string | null;

  @IsOptional()
  @IsBoolean()
  whatsappOptIn?: boolean;

  @IsOptional()
  @IsString()
  notes?: string | null;
}
