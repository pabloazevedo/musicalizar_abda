import { api, type Role, type TeacherAddress, type TeacherDetail, type TeacherSummary } from '../../api/client';
import { formatCep, formatCpf, formatPhone, onlyDigits, phoneToE164 } from '../../utils/brFormats';

export const ADDRESS_KEYS: (keyof TeacherAddress)[] = [
  'cep',
  'addressStreet',
  'addressNumber',
  'addressComplement',
  'addressNeighborhood',
  'addressCity',
  'addressUf',
];
export const SENSITIVE_KEYS: string[] = ['cpf', 'phoneE164', ...ADDRESS_KEYS];

export type TeacherValues = {
  displayName: string;
  email: string;
  password?: string;
  role: Role;
  isActive?: boolean;
  transferClassesTo?: string;
  cpf?: string;
  phoneE164?: string;
} & Partial<Record<keyof TeacherAddress, string>>;

export type TeacherClass = { id: string; teacherId: string; name: string; detail: string };

export const ROLES: { value: Role; label: string; description: string }[] = [
  {
    value: 'TEACHER',
    label: 'Professor',
    description: 'Vê e gerencia apenas as próprias turmas e os alunos delas.',
  },
  {
    value: 'COORDINATOR',
    label: 'Coordenador',
    description: 'Acessa todas as turmas e alunos, gerencia professores e a prestação de contas.',
  },
  {
    value: 'SYSTEM_ANALYST',
    label: 'Analista de Sistemas',
    description: 'Tudo o que a coordenação faz, mais a gestão de usuários e acessos.',
  },
];

export const roleName = (role: Role | undefined) => ROLES.find((r) => r.value === role)?.label ?? '';

export const canEditTeacher = (t: TeacherSummary) => t.role !== 'SYSTEM_ANALYST' || api.isSystemAnalyst;

export function initials(name: string | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (parts[0][0] + last).toUpperCase();
}

export async function loadActiveClasses(): Promise<TeacherClass[]> {
  const groups = await api.listClassGroups();
  return groups
    .filter((g) => g.isActive)
    .map((g) => ({
      id: String(g.id),
      teacherId: String(g.teacherId),
      name: String(g.name),
      detail: [g.instrumentOrSubject, g.startsAtLocal].filter(Boolean).join(' · '),
    }));
}

export function generatePassword(length = 14): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#%&*';
  // descarta valores acima do último múltiplo do alfabeto para não enviesar o sorteio
  const limit = 256 - (256 % alphabet.length);
  let out = '';
  while (out.length < length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(length))) {
      if (byte < limit && out.length < length) out += alphabet[byte % alphabet.length];
    }
  }
  return out;
}

export function sensitiveValues(t: TeacherDetail): Partial<TeacherValues> {
  return {
    cpf: formatCpf(t.cpf),
    phoneE164: formatPhone(t.phoneE164),
    ...Object.fromEntries(ADDRESS_KEYS.map((k) => [k, t[k] ?? undefined])),
    cep: formatCep(t.cep),
  };
}

export function sensitivePayload(v: Partial<TeacherValues>) {
  const address = Object.fromEntries(
    ADDRESS_KEYS.map((k) => [k, (k === 'cep' ? onlyDigits(v.cep) : v[k]?.trim()) || null]),
  ) as TeacherAddress;
  return { cpf: onlyDigits(v.cpf), phoneE164: phoneToE164(v.phoneE164 ?? ''), ...address };
}

export function hasAddress(v: Partial<TeacherValues>): boolean {
  return ADDRESS_KEYS.some((k) => Boolean(v[k]?.trim()));
}

export type TeacherChange = { label: string; payload: Record<string, unknown> };

/** Alterações pendentes, agrupadas como aparecem no resumo da tela. */
export function pendingChanges(
  current: TeacherSummary,
  detail: TeacherDetail | null,
  v: Partial<TeacherValues>,
): TeacherChange[] {
  const changes: TeacherChange[] = [];
  const add = (label: string, payload: Record<string, unknown>) => changes.push({ label, payload });

  const name = v.displayName?.trim() ?? current.displayName;
  if (name !== current.displayName) add('Nome', { displayName: name });
  if (v.role && v.role !== current.role) {
    add(`Papel: ${roleName(v.role)}`, { role: v.role });
  }
  if (v.password) add('Nova senha', { password: v.password });
  if (v.isActive !== undefined && v.isActive !== current.isActive) {
    if (v.isActive) add('Reativar acesso', { isActive: true });
    else if (v.transferClassesTo) {
      add('Desativar acesso e transferir turmas', { isActive: false, transferClassesTo: v.transferClassesTo });
    } else add('Desativar acesso', { isActive: false });
  }
  if (detail) {
    const before = sensitivePayload(sensitiveValues(detail));
    const after = sensitivePayload(v);
    if (after.cpf !== before.cpf) add('CPF', { cpf: after.cpf });
    if (after.phoneE164 !== before.phoneE164) add('Celular', { phoneE164: after.phoneE164 });
    if (ADDRESS_KEYS.some((k) => after[k] !== before[k])) {
      add(after.cep ? 'Endereço' : 'Remover endereço', Object.fromEntries(ADDRESS_KEYS.map((k) => [k, after[k]])));
    }
  }
  return changes;
}

export const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
