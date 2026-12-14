class BrValidators {
  static String onlyDigits(String value) => value.replaceAll(RegExp(r'\D'), '');

  static bool isValidCpf(String raw) {
    final cpf = onlyDigits(raw);
    if (cpf.length != 11) return false;
    if (RegExp(r'^(\d)\1{10}$').hasMatch(cpf)) return false;

    var sum = 0;
    for (var i = 0; i < 9; i++) {
      sum += int.parse(cpf[i]) * (10 - i);
    }
    var rev = (sum * 10) % 11;
    if (rev == 10) rev = 0;
    if (rev != int.parse(cpf[9])) return false;

    sum = 0;
    for (var i = 0; i < 10; i++) {
      sum += int.parse(cpf[i]) * (11 - i);
    }
    rev = (sum * 10) % 11;
    if (rev == 10) rev = 0;
    return rev == int.parse(cpf[10]);
  }

  static bool isValidCep(String raw) => onlyDigits(raw).length == 8;

  static const ufs = {
    'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
    'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN',
    'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
  };

  static bool isValidUf(String raw) => ufs.contains(raw.trim().toUpperCase());

  static bool isBrazilianMobileE164(String raw) =>
      RegExp(r'^\+55[1-9]\d9\d{8}$').hasMatch(raw.trim());

  static String? cpf(String? value, {bool required = true}) {
    final v = value?.trim() ?? '';
    if (v.isEmpty) return required ? 'Informe o CPF' : null;
    return isValidCpf(v) ? null : 'CPF inválido';
  }

  static String? mobile(String? value, {bool required = true}) {
    final v = value?.trim() ?? '';
    if (v.isEmpty) return required ? 'Informe o celular' : null;
    return isBrazilianMobileE164(v)
        ? null
        : 'Use +55DDD9XXXXXXXX (ex.: +5511999998888)';
  }

  static String? cep(String? value, {bool required = false}) {
    final v = value?.trim() ?? '';
    if (v.isEmpty) return required ? 'Informe o CEP' : null;
    return isValidCep(v) ? null : 'CEP inválido';
  }

  static String? uf(String? value, {bool required = false}) {
    final v = value?.trim() ?? '';
    if (v.isEmpty) return required ? 'Informe a UF' : null;
    return isValidUf(v) ? null : 'UF inválida';
  }

  static String? email(String? value, {bool required = false}) {
    final v = value?.trim() ?? '';
    if (v.isEmpty) return required ? 'Informe o e-mail' : null;
    return v.contains('@') ? null : 'E-mail inválido';
  }
}
