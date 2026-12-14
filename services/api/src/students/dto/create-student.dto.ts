import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { BrazilianAddressFieldsDto } from '../../common/br/address.dto';
import { IsBrazilianMobileE164, IsCpf } from '../../common/br/br-validators';

export class CreateStudentDto extends BrazilianAddressFieldsDto {
  @IsString()
  @MinLength(2)
  fullName!: string;

  @IsNotEmpty()
  @IsCpf({ message: 'CPF do aluno inválido' })
  cpf!: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsDateString()
  birthDate?: string;

  @IsNotEmpty()
  @IsBrazilianMobileE164({ message: 'Telefone deve ser celular BR em E.164 (+55…)' })
  phoneE164!: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  guardianName?: string;

  @IsOptional()
  @IsCpf({ message: 'CPF do responsável inválido' })
  guardianCpf?: string;

  @IsOptional()
  @IsBrazilianMobileE164({ message: 'Telefone do responsável inválido' })
  guardianPhoneE164?: string;

  @IsOptional()
  @IsBoolean()
  whatsappOptIn?: boolean;

  @IsOptional()
  @IsString()
  notes?: string;
}
