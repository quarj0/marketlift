import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import 'package:web_socket_channel/io.dart';

import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';

class InboxScreen extends StatefulWidget {
  const InboxScreen({super.key});
  @override
  State<InboxScreen> createState() => _InboxScreenState();
}

class _InboxScreenState extends State<InboxScreen> {
  Future<List<MarketConversation>>? future;
  String? _loadedForAccount;
  bool showArchived = false;

  void reload(MarketliftState app) {
    future = app.repository.conversations(includeArchived: showArchived);
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    if (_loadedForAccount != app.account?.id) {
      _loadedForAccount = app.account?.id;
      future = app.signedIn
          ? app.repository.conversations(includeArchived: showArchived)
          : Future.value(<MarketConversation>[]);
    }
    if (!app.signedIn) {
      return Center(
        child: FilledButton(
          onPressed: () => context.push('/sign-in'),
          child: Text(
            app.t('Entre para ver suas mensagens', 'Sign in to see messages'),
          ),
        ),
      );
    }
    return Column(
      children: [
        Align(
          alignment: Alignment.centerLeft,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
            child: FilterChip(
              label: Text(app.t('Arquivadas', 'Archived')),
              selected: showArchived,
              onSelected: (value) {
                setState(() {
                  showArchived = value;
                  reload(app);
                });
              },
            ),
          ),
        ),
        Expanded(
          child: RefreshIndicator(
            onRefresh: () async {
              setState(() => reload(app));
              await future;
            },
            child: AsyncPanel<List<MarketConversation>>(
              future: future!,
              builder: (context, conversations) {
                final visible = showArchived
                    ? conversations.where((item) => item.archived).toList()
                    : conversations;
                if (visible.isEmpty) {
                  return emptyState(
                    context,
                    Icons.chat_bubble_outline,
                    showArchived
                        ? app.t(
                            'Nenhuma conversa arquivada',
                            'No archived chats',
                          )
                        : app.t(
                            'Nenhuma conversa ainda',
                            'No conversations yet',
                          ),
                    showArchived
                        ? app.t(
                            'Conversas arquivadas aparecem aqui.',
                            'Archived conversations appear here.',
                          )
                        : app.t(
                            'Converse com vendedores dos anúncios que gostar.',
                            'Message sellers from listings you like.',
                          ),
                  );
                }
                return ListView.separated(
                  itemCount: visible.length,
                  separatorBuilder: (_, _) => const Divider(height: 1),
                  itemBuilder: (context, index) {
                    final item = visible[index];
                    return ListTile(
                      minTileHeight: 82,
                      leading: CircleAvatar(
                        child: item.listingImage.isEmpty
                            ? const Icon(Icons.person_outline)
                            : ClipOval(
                                child: ListingPhoto(
                                  item.listingImage,
                                  radius: 0,
                                ),
                              ),
                      ),
                      title: Text(
                        item.participant,
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                      subtitle: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            item.listingTitle,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                          if (item.lastMessage.isNotEmpty)
                            Text(
                              item.lastMessage,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                        ],
                      ),
                      trailing: item.unread > 0
                          ? Badge(label: Text(item.unread.toString()))
                          : IconButton(
                              tooltip: showArchived
                                  ? app.t('Desarquivar', 'Unarchive')
                                  : app.t('Arquivar', 'Archive'),
                              icon: Icon(
                                showArchived
                                    ? Icons.unarchive_outlined
                                    : Icons.archive_outlined,
                              ),
                              onPressed: () async {
                                await app.repository.archiveConversation(
                                  item.id,
                                  !showArchived,
                                );
                                if (context.mounted) {
                                  setState(() => reload(app));
                                }
                              },
                            ),
                      onTap: () => context.push('/conversation/${item.id}'),
                    );
                  },
                );
              },
            ),
          ),
        ),
      ],
    );
  }
}

class ConversationScreen extends StatefulWidget {
  const ConversationScreen({required this.id, super.key});
  final String id;
  @override
  State<ConversationScreen> createState() => _ConversationScreenState();
}

class _ConversationScreenState extends State<ConversationScreen>
    with WidgetsBindingObserver {
  final input = TextEditingController();
  final scroll = ScrollController();
  IOWebSocketChannel? socket;
  StreamSubscription<dynamic>? subscription;
  Timer? reconnect;
  Timer? heartbeat;
  Future<MarketConversation>? thread;
  final messages = <MarketMessage>[];
  bool loading = true;
  bool sending = false;
  bool loadingOlder = false;
  bool hasOlder = false;
  bool connected = false;
  bool blocked = false;
  bool archived = false;
  bool moderating = false;
  String participantId = '';
  String? error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (!mounted) return;
      await load();
      connect();
    });
  }

  Future<void> load() async {
    try {
      final repository = context.read<MarketliftState>().repository;
      final conversation = await repository.conversation(widget.id);
      final history = await repository.messages(widget.id);
      if (!mounted) return;
      setState(() {
        thread = Future.value(conversation);
        blocked = conversation.blocked;
        archived = conversation.archived;
        participantId = conversation.participantId;
        messages.clear();
        absorb(history);
        hasOlder = history.length >= 50;
        loading = false;
        error = null;
      });
      await repository.markRead(widget.id);
      if (mounted) scrollToBottom();
    } catch (failure) {
      if (mounted) {
        setState(() {
          error = failure.toString();
          loading = false;
        });
      }
    }
  }

  Future<void> reloadMessages() async {
    try {
      final repo = context.read<MarketliftState>().repository;
      final incoming = await repo.messages(widget.id);
      if (!mounted) return;
      setState(() => absorb(incoming));
      await repo.markRead(widget.id);
      scrollToBottom();
    } catch (_) {
      /* REST retry remains available */
    }
  }

  void connect() {
    if (!mounted || socket != null) return;
    final api = context.read<MarketliftState>().api;
    if (api.cookieHeader.isEmpty) return;
    try {
      final channel = IOWebSocketChannel.connect(
        api.socketUrl,
        headers: api.socketHeaders,
        pingInterval: const Duration(seconds: 30),
      );
      socket = channel;
      subscription = channel.stream.listen(
        (raw) {
          try {
            final event = jsonDecode(raw.toString());
            if (event is! Map) return;
            final eventType = event['type'];
            if (eventType == 'realtime.ready') {
              if (mounted) setState(() => connected = true);
            }
            if (eventType == 'message.created') {
              final data = objectOf(event['data']);
              final message = objectOf(data['message']);
              if (textOf(message['conversationId']) == widget.id) {
                reloadMessages();
              }
            }
          } catch (_) {}
        },
        onError: (_) => offline(),
        onDone: offline,
      );
    } catch (_) {
      offline();
    }
  }

  void offline() {
    if (!mounted) return;
    subscription?.cancel();
    socket?.sink.close();
    socket = null;
    subscription = null;
    setState(() => connected = false);
    reconnect?.cancel();
    reconnect = Timer(const Duration(seconds: 6), () {
      if (mounted) connect();
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      reloadMessages();
      connect();
    }
  }

  void scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (scroll.hasClients) {
        scroll.animateTo(
          scroll.position.maxScrollExtent,
          duration: const Duration(milliseconds: 180),
          curve: Curves.easeOut,
        );
      }
    });
  }

  void absorb(List<MarketMessage> incoming) {
    final byId = {for (final item in messages) item.id: item};
    for (final item in incoming) {
      byId[item.id] = item;
    }
    final next = byId.values.toList()
      ..sort((a, b) => a.createdAt.compareTo(b.createdAt));
    messages
      ..clear()
      ..addAll(next);
  }

  Future<void> loadOlder() async {
    if (loadingOlder || messages.isEmpty) return;
    final oldest = messages.reduce(
      (a, b) => a.createdAt.isBefore(b.createdAt) ? a : b,
    );
    setState(() => loadingOlder = true);
    try {
      final page = await context.read<MarketliftState>().repository.messages(
        widget.id,
        before: oldest.createdAtRaw,
        beforeId: oldest.id,
      );
      if (!mounted) return;
      final fresh = page.where((item) => !messages.any((e) => e.id == item.id));
      setState(() {
        absorb(page);
        if (page.length < 50 || fresh.isEmpty) hasOlder = false;
      });
    } catch (failure) {
      if (mounted) showError(context, failure);
    } finally {
      if (mounted) setState(() => loadingOlder = false);
    }
  }

  Future<void> send({XFile? image}) async {
    final body = input.text.trim();
    if ((body.isEmpty && image == null) || sending || blocked) return;
    setState(() => sending = true);
    try {
      final repository = context.read<MarketliftState>().repository;
      final uploadId = image == null
          ? null
          : await repository.upload(image, 'message_image');
      final message = await repository.sendMessage(
        widget.id,
        body,
        uploadId: uploadId,
      );
      if (!mounted) return;
      input.clear();
      setState(() {
        if (!messages.any((existing) => existing.id == message.id)) {
          messages.add(message);
        }
      });
      scrollToBottom();
    } catch (failure) {
      if (mounted) showError(context, failure);
    } finally {
      if (mounted) setState(() => sending = false);
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    reconnect?.cancel();
    heartbeat?.cancel();
    subscription?.cancel();
    socket?.sink.close();
    input.dispose();
    scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return Scaffold(
      appBar: AppBar(
        title: FutureBuilder<MarketConversation>(
          future: thread,
          builder: (context, snapshot) => Text(
            snapshot.data?.participant ?? app.t('Conversa', 'Conversation'),
            style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
          ),
        ),
        actions: [
          IconButton(
            tooltip: archived
                ? app.t('Desarquivar conversa', 'Unarchive conversation')
                : app.t('Arquivar conversa', 'Archive conversation'),
            icon: Icon(
              archived ? Icons.unarchive_outlined : Icons.archive_outlined,
            ),
            onPressed: moderating
                ? null
                : () async {
                    setState(() => moderating = true);
                    try {
                      await app.repository.archiveConversation(
                        widget.id,
                        !archived,
                      );
                      if (mounted) setState(() => archived = !archived);
                    } catch (error) {
                      if (mounted) showError(context, error);
                    } finally {
                      if (mounted) setState(() => moderating = false);
                    }
                  },
          ),
          IconButton(
            tooltip: app.t('Denunciar conversa', 'Report conversation'),
            icon: const Icon(Icons.flag_outlined),
            onPressed: participantId.isEmpty
                ? null
                : () => context.push('/report/user/$participantId'),
          ),
          IconButton(
            tooltip: blocked
                ? app.t('Desbloquear usuário', 'Unblock user')
                : app.t('Bloquear usuário', 'Block user'),
            icon: Icon(blocked ? Icons.lock_open : Icons.block),
            onPressed: moderating
                ? null
                : () async {
                    final confirmed = await showDialog<bool>(
                      context: context,
                      builder: (c) => AlertDialog(
                        title: Text(
                          blocked
                              ? app.t('Desbloquear usuário?', 'Unblock user?')
                              : app.t('Bloquear usuário?', 'Block user?'),
                        ),
                        content: Text(
                          app.t(
                            'O bloqueio impede novas mensagens entre as contas.',
                            'Blocking prevents further messages between these accounts.',
                          ),
                        ),
                        actions: [
                          TextButton(
                            onPressed: () => Navigator.pop(c, false),
                            child: Text(app.t('Cancelar', 'Cancel')),
                          ),
                          FilledButton(
                            onPressed: () => Navigator.pop(c, true),
                            child: Text(app.t('Confirmar', 'Confirm')),
                          ),
                        ],
                      ),
                    );
                    if (confirmed != true || !mounted) return;
                    setState(() => moderating = true);
                    try {
                      await app.repository.setBlocked(widget.id, !blocked);
                      if (mounted) setState(() => blocked = !blocked);
                    } catch (e) {
                      if (context.mounted) showError(context, e);
                    } finally {
                      if (mounted) setState(() => moderating = false);
                    }
                  },
          ),
          IconButton(
            tooltip: app.t('Atualizar mensagens', 'Refresh messages'),
            onPressed: reloadMessages,
            icon: Icon(
              connected ? Icons.sync_rounded : Icons.sync_problem_rounded,
            ),
          ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              color: const Color(0xFFFFF5DB),
              child: Text(
                app.t(
                  'Por segurança, não envie dinheiro antes de verificar o produto.',
                  'For safety, do not send money before inspecting the item.',
                ),
                style: const TextStyle(fontSize: 11, color: Color(0xFF624113)),
              ),
            ),
            Expanded(
              child: loading
                  ? const Center(child: CircularProgressIndicator.adaptive())
                  : error != null
                  ? Center(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(error!),
                          TextButton(
                            onPressed: load,
                            child: const Text('Retry'),
                          ),
                        ],
                      ),
                    )
                  : messages.isEmpty
                  ? emptyState(
                      context,
                      Icons.forum_outlined,
                      app.t('Inicie a conversa', 'Start the conversation'),
                      app.t(
                        'Envie uma mensagem ao vendedor.',
                        'Send a message to the seller.',
                      ),
                    )
                  : ListView.builder(
                      controller: scroll,
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 18,
                      ),
                      itemCount: messages.length + (hasOlder ? 1 : 0),
                      itemBuilder: (context, index) {
                        if (hasOlder && index == 0) {
                          return TextButton(
                            onPressed: loadingOlder ? null : loadOlder,
                            child: Text(
                              loadingOlder
                                  ? app.t('Carregando...', 'Loading...')
                                  : app.t(
                                      'Mensagens anteriores',
                                      'Earlier messages',
                                    ),
                            ),
                          );
                        }
                        final item = messages[index - (hasOlder ? 1 : 0)];
                        final mine = item.senderId == app.account?.id;
                        return Align(
                          alignment: mine
                              ? Alignment.centerRight
                              : Alignment.centerLeft,
                          child: ConstrainedBox(
                            constraints: BoxConstraints(
                              maxWidth: MediaQuery.sizeOf(context).width * 0.80,
                            ),
                            child: Container(
                              margin: const EdgeInsets.only(bottom: 9),
                              padding: const EdgeInsets.fromLTRB(13, 10, 13, 8),
                              decoration: BoxDecoration(
                                color: mine
                                    ? (Theme.of(context).brightness ==
                                              Brightness.dark
                                          ? const Color(0xFF214F89)
                                          : const Color(0xFFDFEBFF))
                                    : Theme.of(
                                        context,
                                      ).colorScheme.surfaceContainerHigh,
                                borderRadius: BorderRadius.circular(15),
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.end,
                                children: [
                                  if (item.attachmentUrl != null)
                                    ListingPhoto(item.attachmentUrl!),
                                  if (!mine)
                                    IconButton(
                                      tooltip: app.t(
                                        'Denunciar mensagem',
                                        'Report message',
                                      ),
                                      icon: const Icon(
                                        Icons.flag_outlined,
                                        size: 16,
                                      ),
                                      onPressed: () => context.push(
                                        '/report/message/${item.id}',
                                      ),
                                    ),
                                  Text(
                                    item.text,
                                    style: TextStyle(
                                      fontSize: 14,
                                      color: mine
                                          ? (Theme.of(context).brightness ==
                                                    Brightness.dark
                                                ? Colors.white
                                                : ink)
                                          : Theme.of(
                                              context,
                                            ).colorScheme.onSurface,
                                      height: 1.4,
                                    ),
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    TimeOfDay.fromDateTime(
                                      item.createdAt,
                                    ).format(context),
                                    style: const TextStyle(
                                      fontSize: 10,
                                      color: Colors.blueGrey,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        );
                      },
                    ),
            ),
            Container(
              padding: const EdgeInsets.fromLTRB(10, 9, 10, 12),
              decoration: BoxDecoration(
                color: Theme.of(context).colorScheme.surface,
                border: const Border(top: BorderSide(color: Color(0xFFDAE2EB))),
              ),
              child: Row(
                children: [
                  IconButton(
                    tooltip: app.t('Enviar foto', 'Send photo'),
                    onPressed: sending || blocked
                        ? null
                        : () async {
                            final file = await ImagePicker().pickImage(
                              source: ImageSource.gallery,
                              imageQuality: 85,
                            );
                            if (file != null) await send(image: file);
                          },
                    icon: const Icon(Icons.photo_outlined),
                  ),
                  Expanded(
                    child: TextField(
                      enabled: !blocked,
                      controller: input,
                      textCapitalization: TextCapitalization.sentences,
                      minLines: 1,
                      maxLines: 5,
                      textInputAction: TextInputAction.send,
                      onSubmitted: (_) => send(),
                      decoration: InputDecoration(
                        hintText: app.t(
                          'Escreva sua mensagem',
                          'Write a message',
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    tooltip: app.t('Enviar mensagem', 'Send message'),
                    onPressed: sending || blocked ? null : send,
                    icon: const Icon(Icons.send_rounded),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
