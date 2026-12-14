import 'package:flutter/material.dart';
import '../services/api_client.dart';
import '../widgets/page_frame.dart';
import 'class_detail_screen.dart';

class ClassGroupsScreen extends StatefulWidget {
  const ClassGroupsScreen({super.key, required this.api});

  final ApiClient api;

  @override
  State<ClassGroupsScreen> createState() => _ClassGroupsScreenState();
}

class _ClassGroupsScreenState extends State<ClassGroupsScreen> {
  late Future<List<dynamic>> _future;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    setState(() {
      _future = widget.api.listClassGroups();
    });
  }

  Future<void> _refresh() async {
    final next = widget.api.listClassGroups();
    setState(() => _future = next);
    await next;
  }

  Future<void> _create() async {
    final name = TextEditingController();
    final instrument = TextEditingController();
    final formKey = GlobalKey<FormState>();
    String? teacherId;
    List<Map<String, dynamic>> teachers = const [];

    if (widget.api.isStaff) {
      try {
        teachers = (await widget.api.listTeachers()).cast<Map<String, dynamic>>();
        if (teachers.isNotEmpty) {
          teacherId = teachers.first['id'] as String?;
        }
      } catch (_) {
        // dialog still opens; validation will catch missing teacher
      }
    }

    if (!mounted) return;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocal) => AlertDialog(
          icon: const Icon(Icons.groups_outlined),
          title: const Text('Nova turma'),
          content: Form(
            key: formKey,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextFormField(
                  controller: name,
                  autofocus: true,
                  textInputAction: TextInputAction.next,
                  decoration: const InputDecoration(labelText: 'Nome da turma'),
                  validator: (v) =>
                      (v == null || v.trim().isEmpty) ? 'Informe o nome' : null,
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: instrument,
                  decoration: const InputDecoration(
                    labelText: 'Instrumento / matéria',
                    hintText: 'Opcional',
                  ),
                ),
                if (widget.api.isStaff) ...[
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    // ignore: deprecated_member_use
                    value: teacherId,
                    decoration: const InputDecoration(labelText: 'Professor responsável'),
                    items: teachers
                        .map(
                          (t) => DropdownMenuItem(
                            value: t['id'] as String?,
                            child: Text(t['displayName']?.toString() ?? t['email']?.toString() ?? ''),
                          ),
                        )
                        .toList(),
                    onChanged: (v) => setLocal(() => teacherId = v),
                    validator: (v) =>
                        (v == null || v.isEmpty) ? 'Selecione o professor' : null,
                  ),
                ],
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
              child: const Text('Criar'),
            ),
          ],
        ),
      ),
    );
    if (ok != true) return;
    try {
      await widget.api.createClassGroup(
        name: name.text.trim(),
        instrumentOrSubject:
            instrument.text.trim().isEmpty ? null : instrument.text.trim(),
        teacherId: widget.api.isStaff ? teacherId : null,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Turma criada')),
      );
      _reload();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;

    return PageFrame(
      title: 'Turmas',
      subtitle: 'Organize aulas, chamada, matrículas e avaliações por turma.',
      onRefresh: _refresh,
      actions: [
        IconButton(
          tooltip: 'Atualizar',
          onPressed: _reload,
          icon: const Icon(Icons.refresh),
        ),
      ],
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _create,
        icon: const Icon(Icons.add),
        label: const Text('Nova turma'),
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
          final items = snapshot.data ?? [];
          if (items.isEmpty) {
            return EmptyState(
              icon: Icons.groups_outlined,
              title: 'Nenhuma turma ainda',
              message: 'Crie a primeira turma para começar a matricular alunos.',
              actionLabel: 'Nova turma',
              onAction: _create,
            );
          }

          return Column(
            children: [
              for (final item in items)
                SurfaceCard(
                  onTap: () {
                    Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => ClassDetailScreen(
                          api: widget.api,
                          classGroup: item as Map<String, dynamic>,
                        ),
                      ),
                    );
                  },
                  child: ListTile(
                    leading: CircleAvatar(
                      backgroundColor: scheme.secondaryContainer,
                      foregroundColor: scheme.onSecondaryContainer,
                      child: const Icon(Icons.music_note, size: 20),
                    ),
                    title: Text(
                      item['name'] as String? ?? 'Turma',
                      style: const TextStyle(fontWeight: FontWeight.w600),
                    ),
                    subtitle: Text(
                      (item['instrumentOrSubject'] as String?)?.isNotEmpty == true
                          ? item['instrumentOrSubject'] as String
                          : 'Sem instrumento definido',
                    ),
                    trailing: const Icon(Icons.chevron_right),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}
