import 'package:flutter/material.dart';
import '../services/api_client.dart';
import '../widgets/page_frame.dart';
import 'teacher_form_screen.dart';

class TeachersScreen extends StatefulWidget {
  const TeachersScreen({super.key, required this.api});

  final ApiClient api;

  @override
  State<TeachersScreen> createState() => _TeachersScreenState();
}

class _TeachersScreenState extends State<TeachersScreen> {
  late Future<List<dynamic>> _future;
  String _query = '';

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    setState(() {
      _future = widget.api.listTeachers();
    });
  }

  Future<void> _refresh() async {
    final next = widget.api.listTeachers();
    setState(() => _future = next);
    await next;
  }

  Future<void> _openForm([Map<String, dynamic>? teacher]) async {
    final saved = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => TeacherFormScreen(api: widget.api, teacher: teacher),
      ),
    );
    if (saved == true) _reload();
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;

    return PageFrame(
      title: 'Professores',
      subtitle: 'Cadastro de acesso para professores da escola.',
      onRefresh: _refresh,
      actions: [
        IconButton(
          tooltip: 'Atualizar',
          onPressed: _reload,
          icon: const Icon(Icons.refresh),
        ),
      ],
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _openForm(),
        icon: const Icon(Icons.person_add_alt_1),
        label: const Text('Novo professor'),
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

          final all = (snapshot.data ?? []).cast<Map<String, dynamic>>();
          final q = _query.trim().toLowerCase();
          final items = q.isEmpty
              ? all
              : all
                  .where((t) =>
                      (t['displayName']?.toString().toLowerCase() ?? '').contains(q) ||
                      (t['email']?.toString().toLowerCase() ?? '').contains(q))
                  .toList();

          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              SearchBar(
                hintText: 'Buscar por nome ou e-mail',
                leading: const Icon(Icons.search),
                onChanged: (v) => setState(() => _query = v),
              ),
              const SizedBox(height: 16),
              if (all.isEmpty)
                EmptyState(
                  icon: Icons.badge_outlined,
                  title: 'Nenhum professor cadastrado',
                  message: 'Cadastre o primeiro professor para criar turmas com dono.',
                  actionLabel: 'Novo professor',
                  onAction: () => _openForm(),
                )
              else if (items.isEmpty)
                const EmptyState(
                  icon: Icons.search_off,
                  title: 'Nenhum resultado',
                  message: 'Tente outro nome ou e-mail.',
                )
              else
                ...items.map((item) {
                  final active = item['isActive'] as bool? ?? true;
                  return SurfaceCard(
                    onTap: () => _openForm(item),
                    child: ListTile(
                      leading: CircleAvatar(
                        backgroundColor: active
                            ? scheme.primaryContainer
                            : scheme.surfaceContainerHighest,
                        foregroundColor: active
                            ? scheme.onPrimaryContainer
                            : scheme.onSurfaceVariant,
                        child: const Icon(Icons.badge_outlined, size: 20),
                      ),
                      title: Text(
                        item['displayName'] as String? ?? 'Professor',
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                      subtitle: Text(
                        [
                          item['email']?.toString() ?? '',
                          item['roleLabel']?.toString() ?? item['role']?.toString() ?? '',
                          if (item['phoneE164'] != null) item['phoneE164'].toString(),
                        ].where((e) => e.isNotEmpty).join(' · '),
                      ),
                      trailing: Wrap(
                        spacing: 8,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          StatusChip(
                            label: item['roleLabel']?.toString() ??
                                item['role']?.toString() ??
                                'Professor',
                            tone: StatusChipTone.info,
                          ),
                          StatusChip(
                            label: active ? 'Ativo' : 'Inativo',
                            tone: active
                                ? StatusChipTone.success
                                : StatusChipTone.neutral,
                          ),
                        ],
                      ),
                    ),
                  );
                }),
            ],
          );
        },
      ),
    );
  }
}
