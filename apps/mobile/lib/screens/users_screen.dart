import 'package:flutter/material.dart';
import '../services/api_client.dart';
import '../widgets/page_frame.dart';

class UsersScreen extends StatefulWidget {
  const UsersScreen({super.key, required this.api});

  final ApiClient api;

  @override
  State<UsersScreen> createState() => _UsersScreenState();
}

class _UsersScreenState extends State<UsersScreen> {
  late Future<List<dynamic>> _future;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    setState(() {
      _future = widget.api.listUsers();
    });
  }

  Future<void> _refresh() async {
    final next = widget.api.listUsers();
    setState(() => _future = next);
    await next;
  }

  Future<void> _createStaff() async {
    final email = TextEditingController();
    final name = TextEditingController();
    final password = TextEditingController();
    final cpf = TextEditingController();
    final phone = TextEditingController(text: '+55');
    var role = 'COORDINATOR';
    var alsoTeacher = false;
    final formKey = GlobalKey<FormState>();

    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          icon: const Icon(Icons.manage_accounts_outlined),
          title: const Text('Novo usuário staff'),
          content: Form(
            key: formKey,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  TextFormField(
                    controller: name,
                    decoration: const InputDecoration(labelText: 'Nome'),
                    validator: (v) =>
                        (v == null || v.trim().length < 2) ? 'Informe o nome' : null,
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: email,
                    keyboardType: TextInputType.emailAddress,
                    decoration: const InputDecoration(labelText: 'E-mail'),
                    validator: (v) =>
                        (v == null || !v.contains('@')) ? 'E-mail inválido' : null,
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: password,
                    obscureText: true,
                    decoration: const InputDecoration(labelText: 'Senha inicial'),
                    validator: (v) =>
                        (v == null || v.length < 8) ? 'Mínimo 8 caracteres' : null,
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    // ignore: deprecated_member_use
                    value: role,
                    decoration: const InputDecoration(labelText: 'Papel'),
                    items: const [
                      DropdownMenuItem(
                        value: 'COORDINATOR',
                        child: Text('Coordenador'),
                      ),
                      DropdownMenuItem(
                        value: 'SYSTEM_ANALYST',
                        child: Text('Analista de Sistemas'),
                      ),
                    ],
                    onChanged: (v) {
                      if (v == null) return;
                      setLocal(() => role = v);
                    },
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Também é professor'),
                    subtitle: const Text('Pode ser dono de turmas'),
                    value: alsoTeacher,
                    onChanged: (v) => setLocal(() => alsoTeacher = v),
                  ),
                  if (alsoTeacher) ...[
                    TextFormField(
                      controller: cpf,
                      decoration: const InputDecoration(labelText: 'CPF'),
                      validator: (v) {
                        if (!alsoTeacher) return null;
                        final d = (v ?? '').replaceAll(RegExp(r'\D'), '');
                        return d.length == 11 ? null : 'CPF inválido';
                      },
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: phone,
                      decoration: const InputDecoration(
                        labelText: 'Celular WhatsApp',
                        helperText: 'E.164, ex.: +5511999998888',
                      ),
                      validator: (v) {
                        if (!alsoTeacher) return null;
                        final t = (v ?? '').trim();
                        return RegExp(r'^\+55\d{10,11}$').hasMatch(t)
                            ? null
                            : 'Telefone inválido';
                      },
                    ),
                  ],
                ],
              ),
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
            FilledButton(
              onPressed: () {
                if (formKey.currentState?.validate() ?? false) {
                  Navigator.pop(ctx, true);
                }
              },
              child: const Text('Criar'),
            ),
          ],
        ),
      ),
    );

    if (ok != true) return;
    try {
      await widget.api.createStaffUser({
        'email': email.text.trim(),
        'displayName': name.text.trim(),
        'password': password.text,
        'role': role,
        if (alsoTeacher) ...{
          'alsoTeacher': true,
          'cpf': cpf.text.replaceAll(RegExp(r'\D'), ''),
          'phoneE164': phone.text.trim(),
        },
      });
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Usuário criado')),
      );
      _reload();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    }
  }

  Future<void> _toggleActive(Map<String, dynamic> item) async {
    final id = item['id'] as String?;
    if (id == null) return;
    final active = item['isActive'] as bool? ?? true;
    try {
      await widget.api.updateUser(id, {'isActive': !active});
      _reload();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    }
  }

  Future<void> _changeRole(Map<String, dynamic> item) async {
    final id = item['id'] as String?;
    if (id == null) return;
    final isTeacher = item['isTeacher'] == true;
    var role = item['role']?.toString() ?? 'TEACHER';
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          title: const Text('Alterar papel'),
          content: DropdownButtonFormField<String>(
            // ignore: deprecated_member_use
            value: role,
            decoration: const InputDecoration(labelText: 'Papel RBAC'),
            items: [
              if (isTeacher)
                const DropdownMenuItem(value: 'TEACHER', child: Text('Professor')),
              const DropdownMenuItem(
                value: 'COORDINATOR',
                child: Text('Coordenador'),
              ),
              const DropdownMenuItem(
                value: 'SYSTEM_ANALYST',
                child: Text('Analista de Sistemas'),
              ),
            ],
            onChanged: (v) {
              if (v == null) return;
              setLocal(() => role = v);
            },
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Salvar'),
            ),
          ],
        ),
      ),
    );
    if (ok != true) return;
    try {
      await widget.api.updateUser(id, {'role': role});
      _reload();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    }
  }

  Future<void> _attachTeacher(Map<String, dynamic> item) async {
    final id = item['id'] as String?;
    if (id == null || item['isTeacher'] == true) return;
    final cpf = TextEditingController();
    final phone = TextEditingController(text: '+55');
    final formKey = GlobalKey<FormState>();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Vincular perfil de professor'),
        content: Form(
          key: formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextFormField(
                controller: cpf,
                decoration: const InputDecoration(labelText: 'CPF'),
                validator: (v) {
                  final d = (v ?? '').replaceAll(RegExp(r'\D'), '');
                  return d.length == 11 ? null : 'CPF inválido';
                },
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: phone,
                decoration: const InputDecoration(labelText: 'Celular E.164'),
                validator: (v) {
                  final t = (v ?? '').trim();
                  return RegExp(r'^\+55\d{10,11}$').hasMatch(t)
                      ? null
                      : 'Telefone inválido';
                },
              ),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
          FilledButton(
            onPressed: () {
              if (formKey.currentState?.validate() ?? false) {
                Navigator.pop(ctx, true);
              }
            },
            child: const Text('Vincular'),
          ),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await widget.api.attachTeacher({
        'userId': id,
        'cpf': cpf.text.replaceAll(RegExp(r'\D'), ''),
        'phoneE164': phone.text.trim(),
      });
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Perfil docente vinculado')),
      );
      _reload();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    }
  }

  StatusChipTone _toneForRole(String role) {
    switch (role) {
      case 'COORDINATOR':
        return StatusChipTone.info;
      case 'SYSTEM_ANALYST':
        return StatusChipTone.warning;
      case 'TEACHER':
        return StatusChipTone.success;
      default:
        return StatusChipTone.neutral;
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;

    return PageFrame(
      title: 'Usuários',
      subtitle:
          'Papel e perfil docente são independentes: staff pode ser professor; professor pode virar coord/analista.',
      onRefresh: _refresh,
      actions: [
        IconButton(
          tooltip: 'Atualizar',
          onPressed: _reload,
          icon: const Icon(Icons.refresh),
        ),
      ],
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _createStaff,
        icon: const Icon(Icons.person_add_alt_1),
        label: const Text('Novo staff'),
      ),
      child: FutureBuilder<List<dynamic>>(
        future: _future,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Padding(
              padding: EdgeInsets.all(48),
              child: Center(child: CircularProgressIndicator()),
            );
          }
          if (snapshot.hasError) {
            return EmptyState(
              icon: Icons.error_outline,
              title: 'Não foi possível carregar',
              message: '${snapshot.error}'.replaceFirst('Exception: ', ''),
              actionLabel: 'Tentar de novo',
              onAction: _reload,
            );
          }

          final items = (snapshot.data ?? []).cast<Map<String, dynamic>>();
          if (items.isEmpty) {
            return EmptyState(
              icon: Icons.manage_accounts_outlined,
              title: 'Nenhum usuário',
              message: 'Crie coordenadores ou analistas para administrar o sistema.',
              actionLabel: 'Novo staff',
              onAction: _createStaff,
            );
          }

          return Column(
            children: [
              for (final item in items)
                SurfaceCard(
                  child: ListTile(
                    leading: CircleAvatar(
                      backgroundColor: scheme.primaryContainer,
                      foregroundColor: scheme.onPrimaryContainer,
                      child: Icon(
                        item['role'] == 'TEACHER'
                            ? Icons.badge_outlined
                            : item['role'] == 'SYSTEM_ANALYST'
                                ? Icons.computer_outlined
                                : Icons.admin_panel_settings_outlined,
                        size: 20,
                      ),
                    ),
                    title: Text(
                      item['displayName']?.toString() ?? 'Usuário',
                      style: const TextStyle(fontWeight: FontWeight.w600),
                    ),
                    subtitle: Text(
                      [
                        item['email']?.toString() ?? '',
                        item['roleLabel']?.toString() ?? item['role']?.toString() ?? '',
                        if (item['isTeacher'] == true) 'perfil docente',
                      ].where((e) => e.isNotEmpty).join(' · '),
                    ),
                    trailing: Wrap(
                      spacing: 8,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        StatusChip(
                          label: item['roleLabel']?.toString() ??
                              item['role']?.toString() ??
                              '',
                          tone: _toneForRole(item['role']?.toString() ?? ''),
                        ),
                        if (item['isTeacher'] == true)
                          const StatusChip(
                            label: 'Professor',
                            tone: StatusChipTone.success,
                          ),
                        StatusChip(
                          label: (item['isActive'] as bool? ?? true) ? 'Ativo' : 'Inativo',
                          tone: (item['isActive'] as bool? ?? true)
                              ? StatusChipTone.success
                              : StatusChipTone.neutral,
                        ),
                        IconButton(
                          tooltip: 'Alterar papel',
                          onPressed: () => _changeRole(item),
                          icon: const Icon(Icons.swap_horiz),
                        ),
                        if (item['isTeacher'] != true)
                          IconButton(
                            tooltip: 'Vincular professor',
                            onPressed: () => _attachTeacher(item),
                            icon: const Icon(Icons.school_outlined),
                          ),
                        IconButton(
                          tooltip: (item['isActive'] as bool? ?? true)
                              ? 'Desativar'
                              : 'Ativar',
                          onPressed: () => _toggleActive(item),
                          icon: Icon(
                            (item['isActive'] as bool? ?? true)
                                ? Icons.person_off_outlined
                                : Icons.person_outline,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}
