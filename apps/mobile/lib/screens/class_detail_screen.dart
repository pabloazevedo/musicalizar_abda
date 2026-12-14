import 'package:flutter/material.dart';
import '../services/api_client.dart';
import '../widgets/page_frame.dart';
import 'assessment_form_screen.dart';
import 'attendance_screen.dart';

class ClassDetailScreen extends StatefulWidget {
  const ClassDetailScreen({
    super.key,
    required this.api,
    required this.classGroup,
  });

  final ApiClient api;
  final Map<String, dynamic> classGroup;

  @override
  State<ClassDetailScreen> createState() => _ClassDetailScreenState();
}

class _ClassDetailScreenState extends State<ClassDetailScreen> {
  late Future<List<dynamic>> _enrollments;

  String get _classId => widget.classGroup['id'] as String;
  String get _name => widget.classGroup['name'] as String? ?? 'Turma';

  @override
  void initState() {
    super.initState();
    _reload();
  }

  void _reload() {
    setState(() {
      _enrollments = widget.api.listEnrollments(_classId);
    });
  }

  Future<void> _refresh() async {
    final next = widget.api.listEnrollments(_classId);
    setState(() => _enrollments = next);
    await next;
  }

  String _statusLabel(String status) {
    switch (status) {
      case 'ACTIVE':
        return 'Ativo';
      case 'PAUSED':
        return 'Pausado';
      case 'ENDED':
        return 'Encerrado';
      default:
        return status;
    }
  }

  StatusChipTone _statusTone(String status) {
    switch (status) {
      case 'ACTIVE':
        return StatusChipTone.success;
      case 'PAUSED':
        return StatusChipTone.warning;
      case 'ENDED':
        return StatusChipTone.neutral;
      default:
        return StatusChipTone.neutral;
    }
  }

  Future<void> _enrollStudent() async {
    try {
      final students = await widget.api.listStudents();
      if (!mounted) return;
      if (students.isEmpty) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Cadastre um aluno antes de matricular')),
        );
        return;
      }
      String? selected = (students.first as Map)['id'] as String?;
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          icon: const Icon(Icons.person_add_alt),
          title: const Text('Matricular aluno'),
          content: DropdownButtonFormField<String>(
            // ignore: deprecated_member_use
            value: selected,
            items: students
                .map((s) {
                  final m = s as Map<String, dynamic>;
                  return DropdownMenuItem(
                    value: m['id'] as String,
                    child: Text(m['fullName'] as String? ?? m['id'] as String),
                  );
                })
                .toList(),
            onChanged: (v) => selected = v,
            decoration: const InputDecoration(labelText: 'Aluno'),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancelar')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Matricular')),
          ],
        ),
      );
      if (ok != true || selected == null) return;
      final today = DateTime.now().toIso8601String().split('T').first;
      await widget.api.enroll(
        classGroupId: _classId,
        studentId: selected!,
        enrolledAt: today,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Aluno matriculado')),
      );
      _reload();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    }
  }

  Widget _actionTile({
    required IconData icon,
    required String title,
    required String subtitle,
    required VoidCallback onTap,
    bool primary = false,
  }) {
    final scheme = Theme.of(context).colorScheme;
    return SurfaceCard(
      onTap: onTap,
      padding: const EdgeInsets.all(16),
      child: Row(
        children: [
          CircleAvatar(
            backgroundColor: primary ? scheme.primary : scheme.primaryContainer,
            foregroundColor: primary ? scheme.onPrimary : scheme.onPrimaryContainer,
            child: Icon(icon, size: 20),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: Theme.of(context).textTheme.titleSmall?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                ),
                const SizedBox(height: 2),
                Text(
                  subtitle,
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: scheme.onSurfaceVariant,
                      ),
                ),
              ],
            ),
          ),
          Icon(Icons.chevron_right, color: scheme.onSurfaceVariant),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final instrument = widget.classGroup['instrumentOrSubject'] as String?;

    return Scaffold(
      appBar: AppBar(
        title: Text(_name),
        actions: [
          IconButton(
            tooltip: 'Atualizar',
            onPressed: _reload,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: Align(
          alignment: Alignment.topCenter,
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 960),
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
              children: [
                if (instrument != null && instrument.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(8, 0, 8, 16),
                    child: Text(
                      instrument,
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                            color: scheme.onSurfaceVariant,
                          ),
                    ),
                  ),
                Text(
                  'Ações da turma',
                  style: Theme.of(context).textTheme.titleSmall?.copyWith(
                        fontWeight: FontWeight.w600,
                      ),
                ),
                const SizedBox(height: 8),
                _actionTile(
                  icon: Icons.fact_check_outlined,
                  title: 'Fazer chamada',
                  subtitle: 'Presença, faltas e observações do dia',
                  primary: true,
                  onTap: () {
                    Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => AttendanceScreen(
                          api: widget.api,
                          classGroupId: _classId,
                          className: _name,
                        ),
                      ),
                    );
                  },
                ),
                _actionTile(
                  icon: Icons.star_outline,
                  title: 'Avaliar aluno',
                  subtitle: 'Registrar desempenho e comentários',
                  onTap: () {
                    Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => AssessmentFormScreen(
                          api: widget.api,
                          classGroupId: _classId,
                        ),
                      ),
                    );
                  },
                ),
                _actionTile(
                  icon: Icons.person_add_alt,
                  title: 'Matricular aluno',
                  subtitle: 'Vincular aluno ativo a esta turma',
                  onTap: _enrollStudent,
                ),
                const SizedBox(height: 20),
                Text(
                  'Alunos matriculados',
                  style: Theme.of(context).textTheme.titleSmall?.copyWith(
                        fontWeight: FontWeight.w600,
                      ),
                ),
                const SizedBox(height: 8),
                FutureBuilder<List<dynamic>>(
                  future: _enrollments,
                  builder: (context, snapshot) {
                    if (snapshot.connectionState != ConnectionState.done) {
                      return const Padding(
                        padding: EdgeInsets.all(24),
                        child: Center(child: CircularProgressIndicator()),
                      );
                    }
                    if (snapshot.hasError) {
                      return FeedbackBanner(
                        message: snapshot.error
                            .toString()
                            .replaceFirst('Exception: ', ''),
                      );
                    }
                    final items = snapshot.data ?? [];
                    if (items.isEmpty) {
                      return EmptyState(
                        icon: Icons.school_outlined,
                        title: 'Nenhum aluno nesta turma',
                        message: 'Use Matricular para vincular o primeiro aluno.',
                        actionLabel: 'Matricular',
                        onAction: _enrollStudent,
                      );
                    }
                    return Column(
                      children: items.map((e) {
                        final m = e as Map<String, dynamic>;
                        final student = m['student'] as Map<String, dynamic>? ?? {};
                        final status = m['status']?.toString() ?? '';
                        return SurfaceCard(
                          child: ListTile(
                            leading: CircleAvatar(
                              backgroundColor: scheme.primaryContainer,
                              foregroundColor: scheme.onPrimaryContainer,
                              child: Text(
                                (student['fullName'] as String? ?? '?')
                                    .trim()
                                    .characters
                                    .first
                                    .toUpperCase(),
                              ),
                            ),
                            title: Text(
                              student['fullName']?.toString() ?? 'Aluno',
                              style: const TextStyle(fontWeight: FontWeight.w600),
                            ),
                            subtitle: Text(student['phoneE164']?.toString() ?? ''),
                            trailing: StatusChip(
                              label: _statusLabel(status),
                              tone: _statusTone(status),
                            ),
                          ),
                        );
                      }).toList(),
                    );
                  },
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
