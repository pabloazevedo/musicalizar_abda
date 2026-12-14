import { IsBoolean, IsOptional, IsString, MinLength } from 'class-validator';
import { BrazilianAddressFieldsDto } from '../../common/br/address.dto';
import { IsBrazilianMobileE164, IsCpf } from '../../common/br/br-validators';

export class UpdateTeacherDto extends BrazilianAddressFieldsDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  displayName?: string;

  @IsOptional()
  @IsCpf({ message: 'CPF inválido' })
  cpf?: string;

  @IsOptional()
  @IsBrazilianMobileE164({ message: 'Telefone deve ser celular BR em E.164 (+55…)' })
  phoneE164?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;
}
