import { FakeWhatsAppGateway } from '../../src/whatsapp/whatsapp.gateway';

describe('FakeWhatsAppGateway', () => {
  it('records sent messages', async () => {
    const gw = new FakeWhatsAppGateway();
    const res = await gw.send('+5511999999999', 'Olá Musicalizar - Abda');
    expect(res.providerMessageId).toMatch(/^fake-/);
    expect(gw.sent).toHaveLength(1);
    expect(gw.sent[0].to).toBe('+5511999999999');
  });

  it('can simulate failure once', async () => {
    const gw = new FakeWhatsAppGateway();
    gw.failNext = true;
    await expect(gw.send('+5511999999999', 'x')).rejects.toThrow('simulated');
    const res = await gw.send('+5511999999999', 'ok');
    expect(res.providerMessageId).toBeDefined();
  });
});
