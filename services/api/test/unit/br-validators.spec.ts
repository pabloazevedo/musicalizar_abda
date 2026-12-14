import {
  isValidBrazilianMobileE164,
  isValidCep,
  isValidCpf,
  isValidUf,
} from '../../src/common/br/br-validators';

describe('BR validators', () => {
  it('validates CPF', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true);
    expect(isValidCpf('11111111111')).toBe(false);
    expect(isValidCpf('123')).toBe(false);
  });

  it('validates CEP and UF', () => {
    expect(isValidCep('01310-100')).toBe(true);
    expect(isValidCep('1310')).toBe(false);
    expect(isValidUf('sp')).toBe(true);
    expect(isValidUf('XX')).toBe(false);
  });

  it('validates Brazilian mobile E.164', () => {
    expect(isValidBrazilianMobileE164('+5511999998888')).toBe(true);
    expect(isValidBrazilianMobileE164('+551133334444')).toBe(false);
    expect(isValidBrazilianMobileE164('11999998888')).toBe(false);
  });
});
