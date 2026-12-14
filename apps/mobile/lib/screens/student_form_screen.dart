import 'package:flutter/material.dart';
import '../services/api_client.dart';
import '../utils/br_validators.dart';

class StudentFormScreen extends StatefulWidget {
  const StudentFormScreen({super.key, required this.api, this.student});

  final ApiClient api;
  final Map<String, dynamic>? student;

  @override
  State<StudentFormScreen> createState() => _StudentFormScreenState();
}

class _StudentFormScreenState extends State<StudentFormScreen> {
  late final TextEditingController _name;
  late final TextEditingController _cpf;
  late final TextEditingController _email;
  late final TextEditingController _birthDate;
  late final TextEditingController _phone;
  late final TextEditingController _cep;
  late final TextEditingController _street;
  late final TextEditingController _number;
  late final TextEditingController _complement;
  late final TextEditingController _neighborhood;
  late final TextEditingController _city;
  late final TextEditingController _uf;
  late final TextEditingController _guardian;
  late final TextEditingController _guardianCpf;
  late final TextEditingController _guardianPhone;
  late bool _optIn;
  bool _loading = false;
  String? _error;
  final _formKey = GlobalKey<FormState>();

  bool get _editing => widget.student != null;

  @override
  void initState() {
    super.initState();
    final s = widget.student;
    _name = TextEditingController(text: s?['fullName']?.toString() ?? '');
    _cpf = TextEditingController(text: s?['cpf']?.toString() ?? '');
    _email = TextEditingController(text: s?['email']?.toString() ?? '');
    _birthDate = TextEditingController(
      text: (s?['birthDate']?.toString() ?? '').split('T').first,
    );
    _phone = TextEditingController(text: s?['phoneE164']?.toString() ?? '+55');
    _cep = TextEditingController(text: s?['cep']?.toString() ?? '');
    _street = TextEditingController(text: s?['addressStreet']?.toString() ?? '');
    _number = TextEditingController(text: s?['addressNumber']?.toString() ?? '');
    _complement =
        TextEditingController(text: s?['addressComplement']?.toString() ?? '');
    _neighborhood =
        TextEditingController(text: s?['addressNeighborhood']?.toString() ?? '');
    _city = TextEditingController(text: s?['addressCity']?.toString() ?? '');
    _uf = TextEditingController(text: s?['addressUf']?.toString() ?? '');
    _guardian = TextEditingController(text: s?['guardianName']?.toString() ?? '');
    _guardianCpf = TextEditingController(text: s?['guardianCpf']?.toString() ?? '');
    _guardianPhone =
        TextEditingController(text: s?['guardianPhoneE164']?.toString() ?? '');
    _optIn = s?['whatsappOptIn'] as bool? ?? false;
  }

  @override
  void dispose() {
    for (final c in [
      _name, _cpf, _email, _birthDate, _phone, _cep, _street, _number,
      _complement, _neighborhood, _city, _uf, _guardian, _guardianCpf, _guardianPhone,
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  Map<String, dynamic> _payload() {
    final payload = <String, dynamic>{
      'fullName': _name.text.trim(),
      'cpf': BrValidators.onlyDigits(_cpf.text),
      'phoneE164': _phone.text.trim(),
      'whatsappOptIn': _optIn,
      if (_email.text.trim().isNotEmpty) 'email': _email.text.trim(),
      if (_birthDate.text.trim().isNotEmpty) 'birthDate': _birthDate.text.trim(),
      if (_guardian.text.trim().isNotEmpty) 'guardianName': _guardian.text.trim(),
      if (_guardianCpf.text.trim().isNotEmpty)
        'guardianCpf': BrValidators.onlyDigits(_guardianCpf.text),
      if (_guardianPhone.text.trim().isNotEmpty)
        'guardianPhoneE164': _guardianPhone.text.trim(),
    };
    if (_cep.text.trim().isNotEmpty) {
      payload.addAll({
        'cep': BrValidators.onlyDigits(_cep.text),
        'addressStreet': _street.text.trim(),
        'addressNumber': _number.text.trim(),
        if (_complement.text.trim().isNotEmpty)
          'addressComplement': _complement.text.trim(),
        'addressNeighborhood': _neighborhood.text.trim(),
        'addressCity': _city.text.trim(),
        'addressUf': _uf.text.trim().toUpperCase(),
      });
    }
    return payload;
  }

  Future<void> _save() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      if (_editing) {
        await widget.api.updateStudent(widget.student!['id'] as String, _payload());
      } else {
        await widget.api.createStudent(_payload());
      }
      if (!mounted) return;
      Navigator.pop(context, true);
    } catch (e) {
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(_editing ? 'Editar aluno' : 'Novo aluno')),
      body: Align(
        alignment: Alignment.topCenter,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 720),
          child: Form(
            key: _formKey,
            child: ListView(
              padding: const EdgeInsets.all(24),
              children: [
                Text('Dados pessoais', style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _name,
                  decoration: const InputDecoration(labelText: 'Nome completo'),
                  validator: (v) =>
                      (v == null || v.trim().length < 2) ? 'Informe o nome' : null,
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _cpf,
                  decoration: const InputDecoration(
                    labelText: 'CPF',
                    helperText: 'Somente números ou com máscara',
                  ),
                  validator: BrValidators.cpf,
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _email,
                  keyboardType: TextInputType.emailAddress,
                  decoration: const InputDecoration(labelText: 'E-mail (opcional)'),
                  validator: (v) => BrValidators.email(v),
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _birthDate,
                  decoration: const InputDecoration(
                    labelText: 'Data de nascimento (AAAA-MM-DD)',
                    helperText: 'Menores de 18 anos exigem responsável',
                  ),
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _phone,
                  decoration: const InputDecoration(
                    labelText: 'Celular WhatsApp',
                    helperText: 'E.164 BR, ex.: +5511999998888',
                  ),
                  validator: BrValidators.mobile,
                ),
                const SizedBox(height: 24),
                Text('Endereço', style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _cep,
                  decoration: const InputDecoration(labelText: 'CEP'),
                  validator: (v) => BrValidators.cep(v),
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _street,
                  decoration: const InputDecoration(labelText: 'Logradouro'),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: TextFormField(
                        controller: _number,
                        decoration: const InputDecoration(labelText: 'Número'),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: TextFormField(
                        controller: _complement,
                        decoration: const InputDecoration(labelText: 'Complemento'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _neighborhood,
                  decoration: const InputDecoration(labelText: 'Bairro'),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      flex: 3,
                      child: TextFormField(
                        controller: _city,
                        decoration: const InputDecoration(labelText: 'Cidade'),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: TextFormField(
                        controller: _uf,
                        decoration: const InputDecoration(labelText: 'UF'),
                        textCapitalization: TextCapitalization.characters,
                        validator: (v) => BrValidators.uf(v),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 24),
                Text('Responsável', style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _guardian,
                  decoration: const InputDecoration(labelText: 'Nome do responsável'),
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _guardianCpf,
                  decoration: const InputDecoration(labelText: 'CPF do responsável'),
                  validator: (v) => BrValidators.cpf(v, required: false),
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _guardianPhone,
                  decoration: const InputDecoration(labelText: 'WhatsApp do responsável'),
                  validator: (v) => BrValidators.mobile(v, required: false),
                ),
                const SizedBox(height: 16),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Consentimento WhatsApp'),
                  subtitle: const Text('Permite receber avisos e eventos'),
                  value: _optIn,
                  onChanged: (v) => setState(() => _optIn = v),
                ),
                if (_error != null)
                  Text(
                    _error!,
                    style: TextStyle(color: Theme.of(context).colorScheme.error),
                  ),
                const SizedBox(height: 20),
                Align(
                  alignment: Alignment.centerRight,
                  child: FilledButton(
                    onPressed: _loading ? null : _save,
                    child: Text(_loading ? 'Salvando…' : 'Salvar'),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
