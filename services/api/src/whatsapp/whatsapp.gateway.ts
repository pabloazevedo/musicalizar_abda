export interface WhatsAppSendResult {
  providerMessageId: string;
}

export interface WhatsAppGateway {
  send(toPhoneE164: string, text: string): Promise<WhatsAppSendResult>;
}

export class FakeWhatsAppGateway implements WhatsAppGateway {
  readonly sent: Array<{ to: string; text: string }> = [];
  failNext = false;

  async send(toPhoneE164: string, text: string): Promise<WhatsAppSendResult> {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('simulated provider failure');
    }
    const providerMessageId = `fake-${Date.now()}-${this.sent.length}`;
    this.sent.push({ to: toPhoneE164, text });
    return { providerMessageId };
  }
}

/** Meta WhatsApp Cloud API (Graph). */
export class CloudWhatsAppGateway implements WhatsAppGateway {
  constructor(
    private readonly token: string,
    private readonly phoneNumberId: string,
    private readonly apiVersion = 'v21.0',
  ) {}

  async send(toPhoneE164: string, text: string): Promise<WhatsAppSendResult> {
    const to = toPhoneE164.replace(/^\+/, '');
    const url = `https://graph.facebook.com/${this.apiVersion}/${this.phoneNumberId}/messages`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'text',
        text: { body: text.slice(0, 4096) },
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`WhatsApp Cloud API ${res.status}: ${body}`);
    }
    const json = (await res.json()) as {
      messages?: Array<{ id?: string }>;
    };
    const providerMessageId = json.messages?.[0]?.id ?? `cloud-${Date.now()}`;
    return { providerMessageId };
  }
}

export const WHATSAPP_GATEWAY = Symbol('WHATSAPP_GATEWAY');

export function createWhatsAppGatewayFromEnv(): WhatsAppGateway {
  const mode = (process.env.WHATSAPP_GATEWAY || 'fake').toLowerCase();
  if (mode === 'cloud') {
    const token = process.env.WHATSAPP_CLOUD_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID;
    if (!token || !phoneNumberId) {
      throw new Error('WHATSAPP_CLOUD_TOKEN and WHATSAPP_CLOUD_PHONE_NUMBER_ID required for cloud gateway');
    }
    return new CloudWhatsAppGateway(
      token,
      phoneNumberId,
      process.env.WHATSAPP_CLOUD_API_VERSION || 'v21.0',
    );
  }
  return new FakeWhatsAppGateway();
}
