import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { IsCep, IsUf } from './br-validators';

/** Campos de endereço BR (opcionais; se CEP vier, o serviço exige o restante). */
export class BrazilianAddressFieldsDto {
  @IsOptional()
  @IsCep({ message: 'CEP inválido' })
  cep?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  addressStreet?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(20)
  addressNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  addressComplement?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  addressNeighborhood?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  addressCity?: string;

  @IsOptional()
  @IsUf({ message: 'UF inválida' })
  @MaxLength(2)
  addressUf?: string;
}

export function normalizeAddressInput(dto: BrazilianAddressFieldsDto) {
  return {
    cep: dto.cep ? dto.cep.replace(/\D/g, '') : dto.cep,
    addressStreet: dto.addressStreet?.trim(),
    addressNumber: dto.addressNumber?.trim(),
    addressComplement: dto.addressComplement?.trim() || null,
    addressNeighborhood: dto.addressNeighborhood?.trim(),
    addressCity: dto.addressCity?.trim(),
    addressUf: dto.addressUf ? dto.addressUf.toUpperCase() : dto.addressUf,
  };
}

export function assertAddressCompleteIfStarted(
  dto: BrazilianAddressFieldsDto,
  BadRequest: new (payload: object) => Error,
) {
  const hasAny = !!(
    dto.cep ||
    dto.addressStreet ||
    dto.addressNumber ||
    dto.addressNeighborhood ||
    dto.addressCity ||
    dto.addressUf
  );
  if (!hasAny) return;
  const missing: string[] = [];
  if (!dto.cep) missing.push('cep');
  if (!dto.addressStreet) missing.push('addressStreet');
  if (!dto.addressNumber) missing.push('addressNumber');
  if (!dto.addressNeighborhood) missing.push('addressNeighborhood');
  if (!dto.addressCity) missing.push('addressCity');
  if (!dto.addressUf) missing.push('addressUf');
  if (missing.length) {
    throw new BadRequest({
      code: 'VALIDATION_ERROR',
      message: `Endereço incompleto: informe ${missing.join(', ')}`,
    });
  }
}
