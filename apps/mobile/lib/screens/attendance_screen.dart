import 'package:flutter/material.dart';
import '../services/api_client.dart';
import '../widgets/page_frame.dart';

class AttendanceScreen extends StatefulWidget {
  const AttendanceScreen({
    super.key,
    required this.api,
    required this.classGroupId,
    required this.className,
  });

  final ApiClient api;
  final String classGroupId;
  final String className;

  @override
  State<AttendanceScreen> createState() => _AttendanceScreenState();
}

class _AttendanceScreenState extends State<AttendanceScreen> {
  static const _statusOptions = <(String, String, IconData)>[
    ('PRESENT', 'Presente', Icons.check_circle_outline),
    ('ABSENT', 'Falta', Icons.cancel_outlined),
    ('LATE', 'Atraso', Icons.schedule),
    ('EXCUSED', 'Justificada', Icons.event_busy_outlined),
  ];

  List<Map<String, dynamic>> _students = [];
  final Map<String, String> _status = {};
  final Map<String, TextEditingController> _studentNotes = {};
  final Map<String, bool> _notesExpanded = {};
  final _sessionNotes = TextEditingController();
  DateTime _sessionDate = DateTime.now();
  bool _loading = true;
  bool _saving = false;
  bool _existingSession = false;
  String? _error;

  String get _sessionDateIso =>
      '${_sessionDate.year.toString().padLeft(4, '0')}-'
      '${_sessionDate.month.toString().padLeft(2, '0')}-'
      '${_sessionDate.day.toString().padLeft(2, '0')}';

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _sessionNotes.dispose();
    for (final c in _studentNotes.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final enrollments = await widget.api.listEnrollments(widget.classGroupId);
      final active = enrollments
          .where((e) => (e as Map)['status'] == 'ACTIVE')
          .map((e) => (e as Map)['student'] as Map<String, dynamic>)
          .toList();

      for (final c in _studentNotes.values) {
        c.dispose();
      }
      _studentNotes.clear();
      _status.clear();
      _notesExpanded.clear();

      for (final s in active) {
        final id = s['id'] as String;
        _status[id] = 'PRESENT';
        _studentNotes[id] = TextEditingController();
        _notesExpanded[id] = false;
      }

      final sessions = await widget.api.listAttendance(
        widget.classGroupId,
        from: _sessionDateIso,
        to: _sessionDateIso,
      );

      var existing = false;
      if (sessions.isNotEmpty) {
        final session = sessions.first as Map<String, dynamic>;
        existing = true;
        _sessionNotes.text = session['notes']?.toString() ?? '';
        final records = (session['records'] as List<dynamic>? ?? []);
        for (final raw in records) {
          final r = raw as Map<String, dynamic>;
          final studentId = r['studentId'] as String?;
          if (studentId == null || !_status.containsKey(studentId)) continue;
          _status[studentId] = r['status']?.toString() ?? 'PRESENT';
          final note = r['notes']?.toString() ?? '';
          _studentNotes[studentId]?.text = note;
          _notesExpanded[studentId] = note.isNotEmpty;
        }
      } else {
        _sessionNotes.clear();
      }

      setState(() {
        _students = active;
        _existingSession = existing;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = e.toString().replaceFirst('Exception: ', '');
        _loading = false;
      });
    }
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _sessionDate,
      firstDate: DateTime(2020),
      lastDate: DateTime.now().add(const Duration(days: 1)),
      helpText: 'Data da chamada',
      cancelText: 'Cancelar',
      confirmText: 'Selecionar',
    );
    if (picked == null) return;
    setState(() => _sessionDate = picked);
    await _load();
  }

  Future<void> _save() async {
    if (_students.isEmpty) return;
    setState(() => _saving = true);
    try {
      final records = _status.entries.map((e) {
        final note = _studentNotes[e.key]?.text.trim() ?? '';
        return <String, String>{
          'studentId': e.key,
          'status': e.value,
          if (note.isNotEmpty) 'notes': note,
        };
      }).toList();

      await widget.api.createAttendance(
        classGroupId: widget.classGroupId,
        sessionDate: _sessionDateIso,
        records: records,
        notes: _sessionNotes.text.trim().isEmpty ? null : _sessionNotes.text.trim(),
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(_existingSession ? 'Chamada atualizada' : 'Chamada salva'),
          action: SnackBarAction(label: 'OK', onPressed: () {}),
        ),
      );
      setState(() => _existingSession = true);
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  StatusChipTone _toneFor(String status) {
    switch (status) {
      case 'PRESENT':
        return StatusChipTone.success;
      case 'ABSENT':
        return StatusChipTone.danger;
      case 'LATE':
        return StatusChipTone.warning;
      case 'EXCUSED':
        return StatusChipTone.info;
      default:
        return StatusChipTone.neutral;
    }
  }

  String _labelFor(String status) {
    for (final opt in _statusOptions) {
      if (opt.$1 == status) return opt.$2;
    }
    return status;
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final dateLabel =
        '${_sessionDate.day.toString().padLeft(2, '0')}/'
        '${_sessionDate.month.toString().padLeft(2, '0')}/'
        '${_sessionDate.year}';

    return Scaffold(
      appBar: AppBar(
        title: Text('Chamada · ${widget.className}'),
        actions: [
          IconButton(
            tooltip: 'Atualizar',
            onPressed: _loading ? null : _load,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      bottomNavigationBar: !_loading && _error == null && _students.isNotEmpty
          ? SafeArea(
              child: Material(
                elevation: 3,
                color: scheme.surfaceContainerLowest,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
                  child: FilledButton.icon(
                    onPressed: _saving ? null : _save,
                    icon: _saving
                        ? SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: scheme.onPrimary,
                            ),
                          )
                        : const Icon(Icons.save_outlined),
                    label: Text(
                      _saving
                          ? 'Salvando…'
                          : (_existingSession ? 'Atualizar chamada' : 'Salvar chamada'),
                    ),
                  ),
                ),
              ),
            )
          : null,
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        FeedbackBanner(message: _error!),
                        const SizedBox(height: 16),
                        FilledButton.tonal(onPressed: _load, child: const Text('Tentar de novo')),
                      ],
                    ),
                  ),
                )
              : Align(
                  alignment: Alignment.topCenter,
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 720),
                    child: ListView(
                      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
                      children: [
                        SurfaceCard(
                          padding: const EdgeInsets.all(16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      'Data da aula',
                                      style: Theme.of(context).textTheme.titleSmall?.copyWith(
                                            fontWeight: FontWeight.w600,
                                          ),
                                    ),
                                  ),
                                  FilledButton.tonalIcon(
                                    onPressed: _pickDate,
                                    icon: const Icon(Icons.calendar_today_outlined, size: 18),
                                    label: Text(dateLabel),
                                  ),
                                ],
                              ),
                              if (_existingSession) ...[
                                const SizedBox(height: 10),
                                FeedbackBanner(
                                  isError: false,
                                  message:
                                      'Já existe chamada neste dia. Salvar atualiza os registros.',
                                ),
                              ],
                              const SizedBox(height: 12),
                              TextField(
                                controller: _sessionNotes,
                                maxLines: 3,
                                maxLength: 2000,
                                decoration: const InputDecoration(
                                  labelText: 'Observações da aula',
                                  hintText: 'Ex.: ensaio aberto, material faltando…',
                                  alignLabelWithHint: true,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          'Alunos (${_students.length})',
                          style: Theme.of(context).textTheme.titleSmall?.copyWith(
                                fontWeight: FontWeight.w600,
                              ),
                        ),
                        const SizedBox(height: 8),
                        if (_students.isEmpty)
                          EmptyState(
                            icon: Icons.school_outlined,
                            title: 'Sem alunos ativos',
                            message: 'Matricule alunos nesta turma para fazer a chamada.',
                            actionLabel: 'Voltar',
                            onAction: () => Navigator.pop(context),
                          )
                        else
                          ..._students.map((s) {
                            final id = s['id'] as String;
                            final status = _status[id] ?? 'PRESENT';
                            final expanded = _notesExpanded[id] ?? false;
                            final hasNote =
                                (_studentNotes[id]?.text.trim().isNotEmpty ?? false);
                            return SurfaceCard(
                              padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  Row(
                                    children: [
                                      CircleAvatar(
                                        backgroundColor: scheme.primaryContainer,
                                        foregroundColor: scheme.onPrimaryContainer,
                                        child: Text(
                                          (s['fullName'] as String? ?? '?')
                                              .trim()
                                              .characters
                                              .first
                                              .toUpperCase(),
                                        ),
                                      ),
                                      const SizedBox(width: 12),
                                      Expanded(
                                        child: Text(
                                          s['fullName']?.toString() ?? 'Aluno',
                                          style: Theme.of(context).textTheme.titleSmall?.copyWith(
                                                fontWeight: FontWeight.w600,
                                              ),
                                        ),
                                      ),
                                      StatusChip(
                                        label: _labelFor(status),
                                        tone: _toneFor(status),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 12),
                                  Wrap(
                                    spacing: 8,
                                    runSpacing: 8,
                                    children: [
                                      for (final opt in _statusOptions)
                                        ChoiceChip(
                                          avatar: Icon(opt.$3, size: 16),
                                          label: Text(opt.$2),
                                          selected: status == opt.$1,
                                          onSelected: (_) {
                                            setState(() => _status[id] = opt.$1);
                                          },
                                        ),
                                    ],
                                  ),
                                  const SizedBox(height: 4),
                                  Align(
                                    alignment: Alignment.centerLeft,
                                    child: TextButton.icon(
                                      onPressed: () {
                                        setState(() => _notesExpanded[id] = !expanded);
                                      },
                                      icon: Icon(
                                        expanded || hasNote
                                            ? Icons.sticky_note_2
                                            : Icons.sticky_note_2_outlined,
                                        size: 18,
                                      ),
                                      label: Text(
                                        expanded
                                            ? 'Ocultar observação'
                                            : (hasNote
                                                ? 'Editar observação'
                                                : 'Adicionar observação'),
                                      ),
                                    ),
                                  ),
                                  if (expanded) ...[
                                    TextField(
                                      controller: _studentNotes[id],
                                      maxLines: 2,
                                      maxLength: 1000,
                                      decoration: const InputDecoration(
                                        labelText: 'Observação do aluno',
                                        hintText: 'Opcional',
                                        alignLabelWithHint: true,
                                      ),
                                      onChanged: (_) => setState(() {}),
                                    ),
                                  ],
                                ],
                              ),
                            );
                          }),
                      ],
                    ),
                  ),
                ),
    );
  }
}
