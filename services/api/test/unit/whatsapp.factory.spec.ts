import {
  CloudWhatsAppGateway,
  FakeWhatsAppGateway,
  createWhatsAppGatewayFromEnv,
} from '../../src/whatsapp/whatsapp.gateway';

describe('createWhatsAppGatewayFromEnv', () => {
  const prev = { ...process.env };

  afterEach(() => {
    process.env = { ...prev };
  });

  it('defaults to fake', () => {
    delete process.env.WHATSAPP_GATEWAY;
    expect(createWhatsAppGatewayFromEnv()).toBeInstanceOf(FakeWhatsAppGateway);
  });

  it('builds cloud gateway when configured', () => {
    process.env.WHATSAPP_GATEWAY = 'cloud';
    process.env.WHATSAPP_CLOUD_TOKEN = 'token';
    process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID = '123';
    expect(createWhatsAppGatewayFromEnv()).toBeInstanceOf(CloudWhatsAppGateway);
  });

  it('fails cloud without credentials', () => {
    process.env.WHATSAPP_GATEWAY = 'cloud';
    delete process.env.WHATSAPP_CLOUD_TOKEN;
    delete process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID;
    expect(() => createWhatsAppGatewayFromEnv()).toThrow(/WHATSAPP_CLOUD/);
  });
});
