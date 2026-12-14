import 'package:flutter/material.dart';
import '../services/api_client.dart';
import '../widgets/page_frame.dart';
import 'student_form_screen.dart';

class StudentsScreen extends StatefulWidget {
  const StudentsScreen({super.key, required this.api});

  final ApiClient api;

  @override
  State<StudentsScreen> createState() => _StudentsScreenState();
}

class _StudentsScreenState extends State<StudentsScreen> {
  late Future<List<dynamic>> _future;
  String _query = '';

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    setState(() {
      _future = widget.api.listStudents();
    });
  }

  Future<void> _refresh() async {
    final next = widget.api.listStudents();
    setState(() => _future = next);
    await next;
  }

  Future<void> _openForm([Map<String, dynamic>? student]) async {
    final saved = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => StudentFormScreen(api: widget.api, student: student),
      ),
    );
    if (saved == true) _reload();
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;

    return PageFrame(
      title: 'Alunos',
      subtitle: 'Cadastro, contato WhatsApp e consentimento de comunicação.',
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
        label: const Text('Novo aluno'),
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
                  .where((s) =>
                      (s['fullName']?.toString().toLowerCase() ?? '').contains(q) ||
                      (s['phoneE164']?.toString().toLowerCase() ?? '').contains(q))
                  .toList();

          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              SearchBar(
                hintText: 'Buscar por nome ou telefone',
                leading: const Icon(Icons.search),
                onChanged: (v) => setState(() => _query = v),
              ),
              const SizedBox(height: 16),
              if (all.isEmpty)
                EmptyState(
                  icon: Icons.school_outlined,
                  title: 'Nenhum aluno no seu escopo',
                  message:
                      'Cadastre um aluno ou peça à coordenação para liberar matrículas.',
                  actionLabel: 'Novo aluno',
                  onAction: () => _openForm(),
                )
              else if (items.isEmpty)
                const EmptyState(
                  icon: Icons.search_off,
                  title: 'Nenhum resultado',
                  message: 'Tente outro nome ou número.',
                )
              else
                ...items.map((item) {
                  final optIn = item['whatsappOptIn'] as bool? ?? false;
                  return SurfaceCard(
                    onTap: () => _openForm(item),
                    child: ListTile(
                      leading: CircleAvatar(
                        backgroundColor: scheme.tertiaryContainer,
                        foregroundColor: scheme.onTertiaryContainer,
                        child: Text(
                          (item['fullName'] as String? ?? '?')
                              .trim()
                              .characters
                              .first
                              .toUpperCase(),
                        ),
                      ),
                      title: Text(
                        item['fullName'] as String? ?? 'Aluno',
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                      subtitle: Text(item['phoneE164'] as String? ?? ''),
                      trailing: Tooltip(
                        message:
                            optIn ? 'WhatsApp autorizado' : 'Sem consentimento',
                        child: StatusChip(
                          label: optIn ? 'Opt-in' : 'Sem opt-in',
                          tone: optIn
                              ? StatusChipTone.success
                              : StatusChipTone.neutral,
                        ),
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
