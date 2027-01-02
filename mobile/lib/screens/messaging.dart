import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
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

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    if (_loadedForAccount != app.account?.id) {
      _loadedForAccount = app.account?.id;
      future = app.signedIn
          ? app.repository.conversations()
          : Future.value(<MarketConversation>[]);
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        PageHeader(app.t('Mensagens', 'Messages')),
        Expanded(
          child: !app.signedIn
              ? SignInPrompt(
                  icon: Icons.chat_bubble_outline_rounded,
                  title: app.t('Suas conversas', 'Your conversations'),
                  description: app.t(
                    'Entre para ver suas mensagens.',
                    'Sign in to see your messages.',
                  ),
                )
              : RefreshIndicator(
                  onRefresh: () async {
                    setState(() => future = app.repository.conversations());
                    await future;
                  },
                  child: AsyncPanel<List<MarketConversation>>(
                    future: future!,
                    builder: (context, conversations) => conversations.isEmpty
                        ? ListView(
                            children: [
                              emptyState(
                                context,
                                Icons.chat_bubble_outline_rounded,
                                app.t('Nenhuma conversa ainda', 'No conversations yet'),
                                app.t(
                                  'Converse com vendedores dos anúncios que gostar.',
                                  'Message sellers from listings you like.',
                                ),
                                action: FilledButton(
                                  onPressed: () => context.go('/search'),
                                  child: Text(app.t('Explorar anúncios', 'Browse listings')),
                                ),
                              ),
                            ],
                          )
                        : ListView.separated(
                            padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
                            itemCount: conversations.length,
                            separatorBuilder: (_, _) => const SizedBox(height: 10),
                            itemBuilder: (context, index) =>
                                _ConversationRow(conversations[index]),
                          ),
                  ),
                ),
        ),
      ],
    );
  }
}

class _ConversationRow extends StatelessWidget {
  const _ConversationRow(this.item);
  final MarketConversation item;
  @override
  Widget build(BuildContext context) => Panel(
    padding: const EdgeInsets.all(12),
    onTap: () => context.push('/conversation/${item.id}'),
    child: Row(
      children: [
        SizedBox(
          width: 56,
          height: 56,
          child: ListingPhoto(item.listingImage, radius: 14),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                item.participant,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontWeight: item.unread > 0 ? FontWeight.w800 : FontWeight.w700,
                  fontSize: 15.5,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                item.listingTitle,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: context.brand,
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                ),
              ),
              if (item.lastMessage.isNotEmpty) ...[
                const SizedBox(height: 3),
                Text(
                  item.lastMessage,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: item.unread > 0
                        ? context.colors.onSurface
                        : context.muted,
                    fontSize: 13.5,
                  ),
                ),
              ],
            ],
          ),
        ),
        const SizedBox(width: 8),
        if (item.unread > 0)
          Badge(
            label: Text('${item.unread}'),
            backgroundColor: accent,
            textColor: deepNavy,
            largeSize: 22,
          )
        else
          Icon(Icons.chevron_right_rounded, color: context.muted),
      ],
    ),
  );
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
  bool connected = false;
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
      final conversation = repository.conversation(widget.id);
      final history = await repository.messages(widget.id);
      if (!mounted) return;
      setState(() {
        thread = conversation;
        messages
          ..clear()
          ..addAll(history);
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
      setState(() {
        messages
          ..clear()
          ..addAll(incoming);
      });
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

  Future<void> send() async {
    final body = input.text.trim();
    if (body.isEmpty || sending) return;
    setState(() => sending = true);
    try {
      final message = await context
          .read<MarketliftState>()
          .repository
          .sendMessage(widget.id, body);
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
        titleSpacing: 0,
        title: FutureBuilder<MarketConversation>(
          future: thread,
          builder: (context, snapshot) {
            final data = snapshot.data;
            return Row(
              children: [
                if (data != null) ...[
                  SizedBox(
                    width: 38,
                    height: 38,
                    child: ListingPhoto(data.listingImage, radius: 10),
                  ),
                  const SizedBox(width: 10),
                ],
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        data?.participant ?? app.t('Conversa', 'Conversation'),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      if (data != null)
                        Text(
                          data.listingTitle,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 12,
                            color: context.muted,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                    ],
                  ),
                ),
              ],
            );
          },
        ),
        actions: [
          IconButton(
            tooltip: app.t('Atualizar mensagens', 'Refresh messages'),
            onPressed: reloadMessages,
            icon: Icon(
              connected ? Icons.sync_rounded : Icons.sync_problem_rounded,
              color: connected ? null : accent,
            ),
          ),
        ],
      ),
      body: Column(
        children: [
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 9),
            color: context.isDark
                ? const Color(0xFF3A2507)
                : const Color(0xFFFFF3D6),
            child: Row(
              children: [
                const Icon(Icons.shield_outlined, size: 16, color: accent),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    app.t(
                      'Por segurança, não envie dinheiro antes de verificar o produto.',
                      'For safety, do not send money before inspecting the item.',
                    ),
                    style: TextStyle(
                      fontSize: 12,
                      height: 1.3,
                      color: context.isDark
                          ? const Color(0xFFFFC247)
                          : const Color(0xFF7A4A07),
                    ),
                  ),
                ),
              ],
            ),
          ),
          Expanded(
            child: loading
                ? const Center(child: CircularProgressIndicator.adaptive())
                : error != null
                ? emptyState(
                    context,
                    Icons.cloud_off_rounded,
                    app.t('Não foi possível carregar', 'Could not load chat'),
                    error!,
                    action: OutlinedButton(
                      onPressed: load,
                      child: Text(app.t('Tentar novamente', 'Retry')),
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
                    padding: const EdgeInsets.fromLTRB(14, 16, 14, 16),
                    itemCount: messages.length,
                    itemBuilder: (context, index) => _Bubble(
                      message: messages[index],
                      mine: messages[index].senderId == app.account?.id,
                    ),
                  ),
          ),
          DecoratedBox(
            decoration: BoxDecoration(
              color: context.colors.surface,
              border: Border(top: BorderSide(color: context.line)),
            ),
            child: SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Expanded(
                      child: TextField(
                        controller: input,
                        textCapitalization: TextCapitalization.sentences,
                        minLines: 1,
                        maxLines: 5,
                        textInputAction: TextInputAction.send,
                        onSubmitted: (_) => send(),
                        decoration: InputDecoration(
                          hintText: app.t('Escreva sua mensagem', 'Write a message'),
                          contentPadding: const EdgeInsets.symmetric(
                            horizontal: 18,
                            vertical: 12,
                          ),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(24),
                            borderSide: BorderSide(color: context.line),
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(24),
                            borderSide: BorderSide(color: context.line),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(24),
                            borderSide: BorderSide(color: context.brand, width: 1.6),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    IconButton.filled(
                      tooltip: app.t('Enviar mensagem', 'Send message'),
                      style: IconButton.styleFrom(
                        minimumSize: const Size(48, 48),
                        backgroundColor: accent,
                        foregroundColor: deepNavy,
                      ),
                      onPressed: sending ? null : send,
                      icon: const Icon(Icons.arrow_upward_rounded),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _Bubble extends StatelessWidget {
  const _Bubble({required this.message, required this.mine});
  final MarketMessage message;
  final bool mine;
  @override
  Widget build(BuildContext context) {
    final bg = mine ? context.brand : context.colors.surface;
    final fg = mine ? context.colors.onPrimary : context.colors.onSurface;
    return Align(
      alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxWidth: MediaQuery.sizeOf(context).width * 0.8,
        ),
        child: Container(
          margin: const EdgeInsets.only(bottom: 8),
          padding: const EdgeInsets.fromLTRB(14, 10, 14, 8),
          decoration: BoxDecoration(
            color: bg,
            border: mine ? null : Border.all(color: context.line),
            borderRadius: BorderRadius.only(
              topLeft: const Radius.circular(18),
              topRight: const Radius.circular(18),
              bottomLeft: Radius.circular(mine ? 18 : 4),
              bottomRight: Radius.circular(mine ? 4 : 18),
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(
                message.text,
                style: TextStyle(fontSize: 15, color: fg, height: 1.4),
              ),
              const SizedBox(height: 3),
              Text(
                TimeOfDay.fromDateTime(message.createdAt).format(context),
                style: TextStyle(
                  fontSize: 10.5,
                  color: fg.withValues(alpha: 0.7),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
