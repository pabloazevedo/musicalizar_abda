export const BRAZIL_UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA',
  'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
];

export function onlyDigits(value: string | null | undefined): string {
  return (value ?? '').replace(/\D/g, '');
}

export function formatCpf(value: string | null | undefined): string {
  const d = onlyDigits(value).slice(0, 11);
  return [d.slice(0, 3), d.slice(3, 6), d.slice(6, 9)]
    .filter(Boolean)
    .join('.')
    .concat(d.length > 9 ? `-${d.slice(9)}` : '');
}

export function isValidCpf(value: string | null | undefined): boolean {
  const d = onlyDigits(value);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const check = (len: number) => {
    let total = 0;
    for (let i = 0; i < len; i++) total += Number(d[i]) * (len + 1 - i);
    return ((total * 10) % 11) % 10;
  };
  return check(9) === Number(d[9]) && check(10) === Number(d[10]);
}

/** Dígitos nacionais (DDD + número), aceitando colagem com +55. */
function nationalPhone(value: string | null | undefined): string {
  const d = onlyDigits(value);
  const hasCountry = (value ?? '').trim().startsWith('+55') || (d.length > 11 && d.startsWith('55'));
  return (hasCountry ? d.slice(2) : d).slice(0, 11);
}

export function formatPhone(value: string | null | undefined): string {
  const d = nationalPhone(value);
  if (!d) return '';
  if (d.length <= 2) return `(${d}`;
  const rest = d.slice(2);
  const number = rest.length > 5 ? `${rest.slice(0, 5)}-${rest.slice(5)}` : rest;
  return `(${d.slice(0, 2)}) ${number}`;
}

export function isValidMobile(value: string | null | undefined): boolean {
  return /^[1-9]\d9\d{8}$/.test(nationalPhone(value));
}

export function phoneToE164(value: string): string {
  return `+55${nationalPhone(value)}`;
}

export function formatCep(value: string | null | undefined): string {
  const d = onlyDigits(value).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}
