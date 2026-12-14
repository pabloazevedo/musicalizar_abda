import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';

export const BRAZIL_UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
  'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN',
  'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;

export type BrazilUf = (typeof BRAZIL_UFS)[number];

/** Mantém só dígitos. */
export function onlyDigits(value: string | null | undefined): string {
  return (value ?? '').replace(/\D/g, '');
}

export function normalizeCpf(value: string): string {
  return onlyDigits(value);
}

export function normalizeCep(value: string): string {
  return onlyDigits(value).slice(0, 8);
}

export function isValidCpf(raw: string | null | undefined): boolean {
  const cpf = onlyDigits(raw);
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i += 1) sum += Number(cpf[i]) * (10 - i);
  let rev = (sum * 10) % 11;
  if (rev === 10) rev = 0;
  if (rev !== Number(cpf[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i += 1) sum += Number(cpf[i]) * (11 - i);
  rev = (sum * 10) % 11;
  if (rev === 10) rev = 0;
  return rev === Number(cpf[10]);
}

export function isValidCep(raw: string | null | undefined): boolean {
  return onlyDigits(raw).length === 8;
}

export function isValidUf(raw: string | null | undefined): boolean {
  if (!raw) return false;
  return (BRAZIL_UFS as readonly string[]).includes(raw.toUpperCase());
}

/** Celular BR em E.164: +55 + DDD(2) + 9 + 8 dígitos. */
export function isValidBrazilianMobileE164(raw: string | null | undefined): boolean {
  return /^\+55[1-9]\d9\d{8}$/.test(raw ?? '');
}

export function ageFromBirthDate(isoDate: string, now = new Date()): number {
  const birth = new Date(isoDate);
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age -= 1;
  return age;
}

export function IsCpf(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isCpf',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown) {
          if (value === undefined || value === null || value === '') return true;
          return typeof value === 'string' && isValidCpf(value);
        },
        defaultMessage(args: ValidationArguments) {
          return `${args.property} must be a valid CPF`;
        },
      },
    });
  };
}

export function IsCep(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isCep',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown) {
          if (value === undefined || value === null || value === '') return true;
          return typeof value === 'string' && isValidCep(value);
        },
        defaultMessage(args: ValidationArguments) {
          return `${args.property} must be a valid CEP`;
        },
      },
    });
  };
}

export function IsUf(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isUf',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown) {
          if (value === undefined || value === null || value === '') return true;
          return typeof value === 'string' && isValidUf(value);
        },
        defaultMessage(args: ValidationArguments) {
          return `${args.property} must be a valid Brazilian UF`;
        },
      },
    });
  };
}

export function IsBrazilianMobileE164(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isBrazilianMobileE164',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown) {
          if (value === undefined || value === null || value === '') return true;
          return typeof value === 'string' && isValidBrazilianMobileE164(value);
        },
        defaultMessage(args: ValidationArguments) {
          return `${args.property} must be Brazilian mobile in E.164 (+55DDD9XXXXXXXX)`;
        },
      },
    });
  };
}
