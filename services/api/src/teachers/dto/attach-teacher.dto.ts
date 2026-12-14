import { IsNotEmpty, IsUUID } from 'class-validator';
import { BrazilianAddressFieldsDto } from '../../common/br/address.dto';
import { IsBrazilianMobileE164, IsCpf } from '../../common/br/br-validators';

/** Vincula perfil docente a um usuário existente (coordenador/analista/professor). */
export class AttachTeacherDto extends BrazilianAddressFieldsDto {
  @IsUUID()
  userId!: string;

  @IsNotEmpty()
  @IsCpf({ message: 'CPF inválido' })
  cpf!: string;

  @IsNotEmpty()
  @IsBrazilianMobileE164({ message: 'Telefone deve ser celular BR em E.164 (+55…)' })
  phoneE164!: string;
}
