import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';
import 'account_management.dart';

class SupportScreen extends StatefulWidget {
  const SupportScreen({super.key});
  @override
  State<SupportScreen> createState() => _SupportScreenState();
}

class _SupportScreenState extends State<SupportScreen> {
  Future<List<Map<String, dynamic>>>? future;
  final tickets = <Map<String, dynamic>>[];
  int offset = 0;
  void refresh() {
    setState(() {
      offset = 0;
      tickets.clear();
      future = context.read<MarketliftState>().repository.supportTickets();
    });
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    future ??= app.repository.supportTickets();
    return Scaffold(
      appBar: AppBar(
        title: Text(app.t('Suporte', 'Support')),
        actions: [
          IconButton(
            onPressed: refresh,
            tooltip: app.t('Atualizar', 'Refresh'),
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () async {
          await context.push('/support/new');
          if (mounted) refresh();
        },
        icon: const Icon(Icons.add),
        label: Text(app.t('Novo chamado', 'New ticket')),
      ),
      body: AsyncPanel<List<Map<String, dynamic>>>(
        future: future!,
        builder: (context, batch) {
          for (final item in batch) {
            if (!tickets.any((t) => t['id'] == item['id'])) tickets.add(item);
          }
          return ListView(
            padding: const EdgeInsets.only(bottom: 100),
            children: [
              if (tickets.isEmpty)
                ListTile(
                  title: Text(app.t('Nenhum chamado', 'No tickets yet')),
                ),
              for (final ticket in tickets)
                ListTile(
                  title: Text(textOf(ticket['subject'])),
                  subtitle: Text(
                    '${ticket['reference']} · ${ticket['status']}',
                  ),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => context.push('/support/${ticket['id']}'),
                ),
              if (batch.length == 25)
                TextButton(
                  onPressed: () => setState(() {
                    offset += 25;
                    future = app.repository.supportTickets(offset: offset);
                  }),
                  child: Text(app.t('Carregar mais', 'Load more')),
                ),
            ],
          );
        },
      ),
    );
  }
}

class NewTicketScreen extends StatelessWidget {
  const NewTicketScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return ActionForm(
      title: app.t('Novo chamado', 'New support ticket'),
      fields: const ['subject', 'message'],
      labels: const {
        'subject': 'Assunto / Subject',
        'message': 'Mensagem / Message',
      },
      validators: {'subject': requiredText, 'message': requiredText},
      submit: (v) async {
        final id = await app.repository.createTicket(
          v['subject']!.trim(),
          'other',
          v['message']!.trim(),
        );
        if (context.mounted) context.pushReplacement('/support/$id');
      },
    );
  }
}

class TicketScreen extends StatefulWidget {
  const TicketScreen({required this.id, super.key});
  final String id;
  @override
  State<TicketScreen> createState() => _TicketScreenState();
}

class _TicketScreenState extends State<TicketScreen> {
  Future<Map<String, dynamic>>? future;
  final messages = <Map<String, dynamic>>[];
  int offset = 0;
  XFile? attachment;
  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    future ??= app.repository.supportTicket(widget.id);
    return Scaffold(
      appBar: AppBar(title: Text(app.t('Chamado', 'Support ticket'))),
      body: AsyncPanel<Map<String, dynamic>>(
        future: future!,
        builder: (context, ticket) {
          if (ticket.isEmpty)
            return Center(
              child: Text(app.t('Chamado indisponível', 'Ticket unavailable')),
            );
          for (final message in listOfObjects(ticket['messages'])) {
            if (!messages.any((m) => m['id'] == message['id']))
              messages.add(message);
          }
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                '${ticket['reference']} · ${ticket['status']}',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              Text(textOf(ticket['subject'])),
              for (final message in messages)
                Card(
                  child: ListTile(
                    title: Text(textOf(message['body'])),
                    subtitle: Text(
                      '${textOf(message['senderName'])} · ${textOf(message['createdAt'])}',
                    ),
                    trailing: textOf(message['attachmentUrl']).isEmpty
                        ? null
                        : IconButton(
                            tooltip: app.t('Abrir anexo', 'Open attachment'),
                            icon: const Icon(Icons.attach_file),
                            onPressed: () => launchUrl(
                              Uri.parse(textOf(message['attachmentUrl'])),
                              mode: LaunchMode.externalApplication,
                            ),
                          ),
                  ),
                ),
              if (ticket['messagesHasMore'] == true)
                TextButton(
                  onPressed: () => setState(() {
                    offset += 50;
                    future = app.repository.supportTicket(
                      widget.id,
                      offset: offset,
                    );
                  }),
                  child: Text(app.t('Carregar mais', 'Load more')),
                ),
              OutlinedButton.icon(
                onPressed: () async {
                  final file = await ImagePicker().pickImage(
                    source: ImageSource.gallery,
                    imageQuality: 85,
                  );
                  if (file != null && mounted) {
                    setState(() => attachment = file);
                  }
                },
                icon: const Icon(Icons.attach_file),
                label: Text(
                  attachment == null
                      ? app.t('Anexar imagem', 'Attach image')
                      : attachment!.name,
                ),
              ),
              if (attachment != null)
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(
                    onPressed: () => setState(() => attachment = null),
                    child: Text(app.t('Remover anexo', 'Remove attachment')),
                  ),
                ),
              FilledButton(
                onPressed: () async {
                  await Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (c) => ActionForm(
                        title: app.t('Responder', 'Reply'),
                        fields: const ['message'],
                        labels: const {'message': 'Mensagem / Message'},
                        validators: {'message': requiredText},
                        submit: (v) async {
                          final uploadId = attachment == null
                              ? null
                              : await app.repository.upload(
                                  attachment!,
                                  'support_attachment',
                                );
                          await app.repository.replyTicket(
                            widget.id,
                            v['message']!.trim(),
                            uploadId: uploadId,
                          );
                          attachment = null;
                          if (c.mounted) Navigator.pop(c);
                        },
                      ),
                    ),
                  );
                  if (mounted)
                    setState(() {
                      offset = 0;
                      messages.clear();
                      future = app.repository.supportTicket(widget.id);
                    });
                },
                child: Text(app.t('Responder', 'Reply')),
              ),
            ],
          );
        },
      ),
    );
  }
}
