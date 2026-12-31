import type { WhatsAppConfig, WhatsAppMode, WhatsAppSettings } from '../../api/client';

export type WhatsAppFormValues = Omit<WhatsAppConfig, 'phoneNumberId' | 'templateName'> & {
  phoneNumberId: string;
  templateName: string;
  accessToken: string;
};

export const MODES: { value: WhatsAppMode; label: string; description: string }[] = [
  {
    value: 'fake',
    label: 'Simulação',
    description: 'Os avisos passam pela fila, mas nenhuma mensagem sai do sistema.',
  },
  {
    value: 'cloud',
    label: 'Envio real',
    description: 'As famílias recebem os avisos pela API oficial do WhatsApp (Meta).',
  },
];

export const FORMATS: { value: WhatsAppConfig['messageFormat']; label: string; description: string }[] = [
  {
    value: 'template',
    label: 'Modelo aprovado',
    description: 'Recomendado. Chega a qualquer momento usando um modelo aprovado pela Meta.',
  },
  {
    value: 'text',
    label: 'Texto livre',
    description: 'Só chega a quem escreveu para o instituto nas últimas 24 horas.',
  },
];

export const LANGUAGES = [
  { value: 'pt_BR', label: 'Português (Brasil)' },
  { value: 'pt_PT', label: 'Português (Portugal)' },
  { value: 'en_US', label: 'Inglês (EUA)' },
  { value: 'en', label: 'Inglês' },
  { value: 'es', label: 'Espanhol' },
];

export const PARAM_OPTIONS = [
  { value: 2, label: 'Duas: título e mensagem' },
  { value: 1, label: 'Uma: título e mensagem juntos' },
  { value: 0, label: 'Nenhuma (texto fixo)' },
];

export function templatePreview(params: WhatsAppConfig['templateParams']): string {
  switch (params) {
    case 2:
      return 'Aviso do Instituto Abda: {{1}}\n{{2}}\nEm caso de dúvidas, fale com a coordenação.';
    case 1:
      return 'Aviso do Instituto Abda: {{1}}\nEm caso de dúvidas, fale com a coordenação.';
    case 0:
      return 'Olá! Há um novo aviso do Instituto Abda. Responda esta mensagem para saber mais.';
    default: {
      const unknown: never = params;
      return unknown;
    }
  }
}

export function toFormValues(s: WhatsAppSettings): WhatsAppFormValues {
  return {
    provider: s.provider,
    sendingEnabled: s.sendingEnabled,
    phoneNumberId: s.phoneNumberId ?? '',
    apiVersion: s.apiVersion,
    messageFormat: s.messageFormat,
    templateName: s.templateName ?? '',
    templateLanguage: s.templateLanguage,
    templateParams: s.templateParams,
    accessToken: '',
  };
}

export function toPayload(v: WhatsAppFormValues): WhatsAppConfig & { accessToken?: string } {
  const token = v.accessToken?.trim();
  return {
    provider: v.provider,
    sendingEnabled: v.sendingEnabled,
    phoneNumberId: v.phoneNumberId?.trim() || null,
    apiVersion: v.apiVersion.trim(),
    messageFormat: v.messageFormat,
    templateName: v.templateName?.trim() || null,
    templateLanguage: v.templateLanguage,
    templateParams: v.templateParams,
    ...(token ? { accessToken: token } : {}),
  };
}

export function channelStatus(s: WhatsAppSettings): { color: string; label: string } {
  if (s.provider === 'cloud' && (!s.hasAccessToken || !s.phoneNumberId)) {
    return { color: 'error', label: 'Configuração incompleta' };
  }
  if (!s.sendingEnabled) return { color: 'warning', label: 'Envio pausado' };
  return s.provider === 'cloud'
    ? { color: 'success', label: 'Envio real ativo' }
    : { color: 'processing', label: 'Modo simulação' };
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

export const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
