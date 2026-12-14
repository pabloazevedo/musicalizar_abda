import 'package:flutter/material.dart';
import '../services/api_client.dart';

class AssessmentFormScreen extends StatefulWidget {
  const AssessmentFormScreen({
    super.key,
    required this.api,
    required this.classGroupId,
  });

  final ApiClient api;
  final String classGroupId;

  @override
  State<AssessmentFormScreen> createState() => _AssessmentFormScreenState();
}

class _AssessmentFormScreenState extends State<AssessmentFormScreen> {
  List<Map<String, dynamic>> _students = [];
  String? _studentId;
  final _rubric = TextEditingController(text: 'Desempenho');
  final _comment = TextEditingController();
  final _score = TextEditingController(text: '8');
  bool _loading = true;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final enrollments = await widget.api.listEnrollments(widget.classGroupId);
    final active = enrollments
        .where((e) => (e as Map)['status'] == 'ACTIVE')
        .map((e) => (e as Map)['student'] as Map<String, dynamic>)
        .toList();
    setState(() {
      _students = active;
      _studentId = active.isNotEmpty ? active.first['id'] as String : null;
      _loading = false;
    });
  }

  Future<void> _save() async {
    if (_studentId == null) return;
    setState(() => _saving = true);
    try {
      final today = DateTime.now().toIso8601String().split('T').first;
      await widget.api.createAssessment({
        'studentId': _studentId,
        'classGroupId': widget.classGroupId,
        'assessedAt': today,
        'score': double.tryParse(_score.text.replaceAll(',', '.')) ?? 0,
        'rubricLabel': _rubric.text.trim(),
        'comment': _comment.text.trim().isEmpty ? 'Sem comentário' : _comment.text.trim(),
      });
      if (!mounted) return;
      Navigator.pop(context);
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Nova avaliação')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                DropdownButtonFormField<String>(
                  value: _studentId,
                  items: _students
                      .map(
                        (s) => DropdownMenuItem(
                          value: s['id'] as String,
                          child: Text(s['fullName']?.toString() ?? ''),
                        ),
                      )
                      .toList(),
                  onChanged: (v) => setState(() => _studentId = v),
                  decoration: const InputDecoration(labelText: 'Aluno'),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _rubric,
                  decoration: const InputDecoration(labelText: 'Critério'),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _score,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'Nota'),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _comment,
                  maxLines: 3,
                  decoration: const InputDecoration(labelText: 'Comentário'),
                ),
                const SizedBox(height: 16),
                FilledButton(
                  onPressed: _saving || _studentId == null ? null : _save,
                  child: Text(_saving ? 'Salvando…' : 'Salvar avaliação'),
                ),
              ],
            ),
    );
  }
}
