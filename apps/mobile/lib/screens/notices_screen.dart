import 'package:flutter/material.dart';
import '../services/api_client.dart';
import '../widgets/page_frame.dart';

class NoticesScreen extends StatefulWidget {
  const NoticesScreen({super.key, required this.api});

  final ApiClient api;

  @override
  State<NoticesScreen> createState() => _NoticesScreenState();
}

class _NoticesScreenState extends State<NoticesScreen> {
  List<dynamic> _classes = [];
  String? _classId;
  final _title = TextEditingController();
  final _body = TextEditingController();
  final _formKey = GlobalKey<FormState>();
  bool _loading = true;
  bool _sending = false;
  String? _lastJobsSummary;
  String? _error;

  @override
  void initState() {
    super.initState();
    _bootstrap();
  }

  @override
  void dispose() {
    _title.dispose();
    _body.dispose();
    super.dispose();
  }

  Future<void> _bootstrap() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final classes = await widget.api.listClassGroups();
      setState(() {
        _classes = classes;
        _classId = classes.isNotEmpty ? (classes.first as Map)['id'] as String : null;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = e.toString().replaceFirst('Exception: ', '');
        _loading = false;
      });
    }
  }

  Future<void> _send() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    if (_classId == null) return;
    setState(() {
      _sending = true;
      _lastJobsSummary = null;
    });
    try {
      final notice = await widget.api.createNotice({
        'title': _title.text.trim(),
        'body': _body.text.trim(),
        'segment': 'CLASS_GROUP',
        'classGroupId': _classId,
      });
      final jobs = await widget.api.noticeJobs(notice['id'] as String);
      final counts = <String, int>{};
      for (final j in jobs) {
        final status = (j as Map)['status'] as String? ?? 'UNKNOWN';
        counts[status] = (counts[status] ?? 0) + 1;
      }
      setState(() {
        _lastJobsSummary = counts.entries.map((e) => '${e.key}: ${e.value}').join(' · ');
        _title.clear();
        _body.clear();
      });
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Aviso enfileirado')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;

    return PageFrame(
      title: 'Avisos',
      subtitle: 'Comunicados por WhatsApp para uma turma, respeitando o opt-in.',
      maxContentWidth: 720,
      onRefresh: _bootstrap,
      child: _loading
          ? const Padding(
              padding: EdgeInsets.all(48),
              child: Center(child: CircularProgressIndicator()),
            )
          : _error != null
              ? EmptyState(
                  icon: Icons.error_outline,
                  title: 'Não foi possível carregar',
                  message: _error!,
                  actionLabel: 'Tentar de novo',
                  onAction: _bootstrap,
                )
              : _classes.isEmpty
                  ? const EmptyState(
                      icon: Icons.campaign_outlined,
                      title: 'Crie uma turma primeiro',
                      message:
                          'Os avisos são enviados por turma com alunos matriculados.',
                    )
                  : Form(
                      key: _formKey,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          SurfaceCard(
                            padding: const EdgeInsets.all(20),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                Text(
                                  'Novo comunicado',
                                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                                        fontWeight: FontWeight.w700,
                                      ),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  'Somente alunos com opt-in de WhatsApp recebem a mensagem.',
                                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                                        color: scheme.onSurfaceVariant,
                                      ),
                                ),
                                const SizedBox(height: 16),
                                DropdownButtonFormField<String>(
                                  // ignore: deprecated_member_use
                                  value: _classId,
                                  items: _classes
                                      .map((c) {
                                        final m = c as Map<String, dynamic>;
                                        return DropdownMenuItem(
                                          value: m['id'] as String,
                                          child: Text(m['name'] as String? ?? ''),
                                        );
                                      })
                                      .toList(),
                                  onChanged: (v) => setState(() => _classId = v),
                                  decoration: const InputDecoration(
                                    labelText: 'Turma destinatária',
                                  ),
                                ),
                                const SizedBox(height: 12),
                                TextFormField(
                                  controller: _title,
                                  decoration: const InputDecoration(labelText: 'Título'),
                                  textInputAction: TextInputAction.next,
                                  validator: (v) => (v == null || v.trim().isEmpty)
                                      ? 'Informe o título'
                                      : null,
                                ),
                                const SizedBox(height: 12),
                                TextFormField(
                                  controller: _body,
                                  maxLines: 6,
                                  decoration: const InputDecoration(
                                    labelText: 'Mensagem',
                                    alignLabelWithHint: true,
                                    hintText: 'Escreva o aviso que será enviado no WhatsApp',
                                  ),
                                  validator: (v) => (v == null || v.trim().isEmpty)
                                      ? 'Informe a mensagem'
                                      : null,
                                ),
                                const SizedBox(height: 20),
                                Align(
                                  alignment: Alignment.centerRight,
                                  child: FilledButton.icon(
                                    onPressed:
                                        _sending || _classId == null ? null : _send,
                                    icon: _sending
                                        ? SizedBox(
                                            width: 16,
                                            height: 16,
                                            child: CircularProgressIndicator(
                                              strokeWidth: 2,
                                              color: scheme.onPrimary,
                                            ),
                                          )
                                        : const Icon(Icons.send),
                                    label: Text(
                                      _sending ? 'Enfileirando…' : 'Enviar aviso',
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          if (_lastJobsSummary != null) ...[
                            const SizedBox(height: 8),
                            SurfaceCard(
                              child: ListTile(
                                leading: Icon(
                                  Icons.outbox,
                                  color: scheme.onSecondaryContainer,
                                ),
                                title: const Text('Status dos envios'),
                                subtitle: Text(_lastJobsSummary!),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
    );
  }
}
