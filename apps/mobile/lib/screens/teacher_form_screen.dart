import 'package:flutter/material.dart';
import '../services/api_client.dart';
import '../utils/br_validators.dart';

class TeacherFormScreen extends StatefulWidget {
  const TeacherFormScreen({super.key, required this.api, this.teacher});

  final ApiClient api;
  final Map<String, dynamic>? teacher;

  @override
  State<TeacherFormScreen> createState() => _TeacherFormScreenState();
}

class _TeacherFormScreenState extends State<TeacherFormScreen> {
  late final TextEditingController _name;
  late final TextEditingController _email;
  late final TextEditingController _cpf;
  late final TextEditingController _phone;
  late final TextEditingController _password;
  late final TextEditingController _cep;
  late final TextEditingController _street;
  late final TextEditingController _number;
  late final TextEditingController _complement;
  late final TextEditingController _neighborhood;
  late final TextEditingController _city;
  late final TextEditingController _uf;
  late bool _active;
  late String _role;
  bool _obscure = true;
  bool _loading = false;
  String? _error;
  final _formKey = GlobalKey<FormState>();

  bool get _editing => widget.teacher != null;

  @override
  void initState() {
    super.initState();
    final t = widget.teacher;
    _name = TextEditingController(text: t?['displayName']?.toString() ?? '');
    _email = TextEditingController(text: t?['email']?.toString() ?? '');
    _cpf = TextEditingController(text: t?['cpf']?.toString() ?? '');
    _phone = TextEditingController(text: t?['phoneE164']?.toString() ?? '+55');
    _password = TextEditingController();
    _cep = TextEditingController(text: t?['cep']?.toString() ?? '');
    _street = TextEditingController(text: t?['addressStreet']?.toString() ?? '');
    _number = TextEditingController(text: t?['addressNumber']?.toString() ?? '');
    _complement =
        TextEditingController(text: t?['addressComplement']?.toString() ?? '');
    _neighborhood =
        TextEditingController(text: t?['addressNeighborhood']?.toString() ?? '');
    _city = TextEditingController(text: t?['addressCity']?.toString() ?? '');
    _uf = TextEditingController(text: t?['addressUf']?.toString() ?? '');
    _active = t?['isActive'] as bool? ?? true;
    _role = t?['role']?.toString() ?? 'TEACHER';
  }

  @override
  void dispose() {
    for (final c in [
      _name, _email, _cpf, _phone, _password, _cep, _street, _number,
      _complement, _neighborhood, _city, _uf,
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  Map<String, dynamic> _addressPayload() {
    if (_cep.text.trim().isEmpty) return {};
    return {
      'cep': BrValidators.onlyDigits(_cep.text),
      'addressStreet': _street.text.trim(),
      'addressNumber': _number.text.trim(),
      if (_complement.text.trim().isNotEmpty)
        'addressComplement': _complement.text.trim(),
      'addressNeighborhood': _neighborhood.text.trim(),
      'addressCity': _city.text.trim(),
      'addressUf': _uf.text.trim().toUpperCase(),
    };
  }

  Future<void> _save() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      if (_editing) {
        await widget.api.updateTeacher(widget.teacher!['id'] as String, {
          'displayName': _name.text.trim(),
          'cpf': BrValidators.onlyDigits(_cpf.text),
          'phoneE164': _phone.text.trim(),
          'isActive': _active,
          'role': _role,
          if (_password.text.isNotEmpty) 'password': _password.text,
          ..._addressPayload(),
        });
      } else {
        await widget.api.createTeacher({
          'displayName': _name.text.trim(),
          'email': _email.text.trim(),
          'password': _password.text,
          'cpf': BrValidators.onlyDigits(_cpf.text),
          'phoneE164': _phone.text.trim(),
          'role': _role,
          ..._addressPayload(),
        });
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
      appBar: AppBar(title: Text(_editing ? 'Editar professor' : 'Novo professor')),
      body: Align(
        alignment: Alignment.topCenter,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 720),
          child: Form(
            key: _formKey,
            child: ListView(
              padding: const EdgeInsets.all(24),
              children: [
                Text('Acesso e identificação', style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _name,
                  decoration: const InputDecoration(labelText: 'Nome completo'),
                  validator: (v) =>
                      (v == null || v.trim().length < 2) ? 'Informe o nome' : null,
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _email,
                  enabled: !_editing,
                  keyboardType: TextInputType.emailAddress,
                  decoration: const InputDecoration(labelText: 'E-mail de login'),
                  validator: (v) => BrValidators.email(v, required: true),
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _cpf,
                  decoration: const InputDecoration(labelText: 'CPF'),
                  validator: BrValidators.cpf,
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
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  // ignore: deprecated_member_use
                  value: _role,
                  decoration: const InputDecoration(
                    labelText: 'Papel no sistema',
                    helperText:
                        'Professor pode ser só docente, ou também coordenador/analista',
                  ),
                  items: const [
                    DropdownMenuItem(value: 'TEACHER', child: Text('Professor')),
                    DropdownMenuItem(
                      value: 'COORDINATOR',
                      child: Text('Coordenador (também professor)'),
                    ),
                    DropdownMenuItem(
                      value: 'SYSTEM_ANALYST',
                      child: Text('Analista de Sistemas (também professor)'),
                    ),
                  ],
                  onChanged: (v) {
                    if (v == null) return;
                    setState(() => _role = v);
                  },
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _password,
                  obscureText: _obscure,
                  decoration: InputDecoration(
                    labelText: _editing ? 'Nova senha (opcional)' : 'Senha inicial',
                    suffixIcon: IconButton(
                      onPressed: () => setState(() => _obscure = !_obscure),
                      icon: Icon(
                        _obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined,
                      ),
                    ),
                  ),
                  validator: (v) {
                    if (_editing && (v == null || v.isEmpty)) return null;
                    if (v == null || v.length < 8) return 'Mínimo 8 caracteres';
                    return null;
                  },
                ),
                if (_editing) ...[
                  const SizedBox(height: 8),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Conta ativa'),
                    value: _active,
                    onChanged: (v) => setState(() => _active = v),
                  ),
                ],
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
                if (_error != null) ...[
                  const SizedBox(height: 12),
                  Text(
                    _error!,
                    style: TextStyle(color: Theme.of(context).colorScheme.error),
                  ),
                ],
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
