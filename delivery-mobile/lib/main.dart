import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:geolocator/geolocator.dart';
import 'package:url_launcher/url_launcher.dart';

import 'api.dart';
import 'controller.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  const apiUrl = String.fromEnvironment(
    'MARKETLIFT_API_URL',
    defaultValue: 'https://api.marketlift.com.br',
  );
  runApp(
    CourierApp(
      controller: CourierController(
        NativeCourierApi(
          origin: Uri.parse(apiUrl),
          vault: SecureSessionVault(),
        ),
      ),
    ),
  );
}

String words(BuildContext context, String en, String pt) =>
    Localizations.localeOf(context).languageCode == 'pt' ? pt : en;

class CourierApp extends StatelessWidget {
  const CourierApp({super.key, required this.controller, this.locale});
  final CourierController controller;
  final Locale? locale;
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'Marketlift Delivery',
    debugShowCheckedModeBanner: false,
    theme: ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xff174c76)),
    ),
    darkTheme: ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(
        seedColor: const Color(0xff56a8e5),
        brightness: Brightness.dark,
      ),
    ),
    themeMode: ThemeMode.system,
    locale: locale,
    supportedLocales: const [Locale('en'), Locale('pt', 'BR'), Locale('pt')],
    localizationsDelegates: GlobalMaterialLocalizations.delegates,
    home: CourierHome(controller: controller),
  );
}

class CourierHome extends StatefulWidget {
  const CourierHome({super.key, required this.controller});
  final CourierController controller;
  @override
  State<CourierHome> createState() => _CourierHomeState();
}

class _CourierHomeState extends State<CourierHome> with WidgetsBindingObserver {
  CourierController get c => widget.controller;
  Timer? _refreshTimer;
  Timer? _locationTimer;
  String? _trackedId;
  bool _foreground = true;
  bool _locating = false;
  String? _gpsError;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    c.addListener(_controllerChanged);
    unawaited(c.initialize());
    _refreshTimer = Timer.periodic(const Duration(seconds: 30), (_) {
      if (_foreground && !c.history) unawaited(c.refresh());
    });
  }

  void _controllerChanged() {
    if (!c.signedIn ||
        !c.online ||
        c.history ||
        !c.items.any(
          (row) => row.id == _trackedId && row.actions.contains('location'),
        )) {
      _stopTracking();
    }
    if (mounted) setState(() {});
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _foreground = state == AppLifecycleState.resumed;
    if (!_foreground) {
      _stopTracking();
      if (mounted) setState(() {});
    } else {
      unawaited(c.refresh());
    }
  }

  void _stopTracking() {
    _locationTimer?.cancel();
    _locationTimer = null;
    _trackedId = null;
  }

  Future<void> _startTracking(Assignment row) async {
    if (!_foreground || !c.online || c.busy || c.pending != null) return;
    final consent = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(
          words(
            context,
            'Share delivery location?',
            'Compartilhar localização da entrega?',
          ),
        ),
        content: Text(
          words(
            context,
            'While this app is open, your location is sent only for this assigned delivery. Stop sharing at any time. It stops when you leave the app.',
            'Enquanto o app estiver aberto, sua localização será enviada apenas para esta entrega. Pare quando quiser. O compartilhamento termina ao sair do app.',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: Text(words(context, 'Cancel', 'Cancelar')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(words(context, 'Continue', 'Continuar')),
          ),
        ],
      ),
    );
    if (consent != true || !mounted || !_foreground || !c.items.contains(row)) {
      return;
    }
    try {
      if (!await Geolocator.isLocationServiceEnabled()) {
        throw StateError('service');
      }
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission != LocationPermission.always &&
          permission != LocationPermission.whileInUse) {
        throw StateError('permission');
      }
      if (!mounted || !_foreground || !c.items.contains(row)) return;
      _stopTracking();
      setState(() {
        _gpsError = null;
        _trackedId = row.id;
      });
      await _sendLocation();
      if (!mounted || _trackedId == null) return;
      _locationTimer = Timer.periodic(const Duration(seconds: 45), (_) {
        unawaited(_sendLocation());
      });
    } catch (_) {
      if (mounted) setState(() => _gpsError = 'permission');
    }
  }

  Future<void> _sendLocation() async {
    final id = _trackedId;
    if (id == null ||
        !_foreground ||
        _locating ||
        c.busy ||
        c.refreshing ||
        !c.online ||
        c.pending != null) {
      return;
    }
    _locating = true;
    try {
      final position = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 15),
        ),
      );
      if (!mounted || !_foreground || _trackedId != id || !c.signedIn) return;
      final rows = c.items.where(
        (r) => r.id == id && r.actions.contains('location'),
      );
      if (rows.isEmpty) return;
      await c.perform(rows.first, 'location', {
        'latitude': position.latitude,
        'longitude': position.longitude,
        'recorded_at': position.timestamp.toUtc().toIso8601String(),
      });
      if (mounted && c.error != null) setState(() => _gpsError = 'send');
    } catch (_) {
      if (mounted) {
        _stopTracking();
        setState(() => _gpsError = 'position');
      }
    } finally {
      _locating = false;
    }
  }

  Future<void> _navigate(String address) async {
    final uri = Uri.https('www.google.com', '/maps/dir/', {
      'api': '1',
      'destination': address,
    });
    try {
      final ok = await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!ok) throw StateError('map');
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            words(
              context,
              'Could not open maps. Read the address on this page.',
              'Não foi possível abrir o mapa. Consulte o endereço nesta tela.',
            ),
          ),
        ),
      );
    }
  }

  String _error(String? code) => switch (code) {
    'rider' => words(
      context,
      'This account is not an active courier. Contact dispatch.',
      'Esta conta não é de um entregador ativo. Fale com a operação.',
    ),
    'confirmed_refresh_failed' => words(
      context,
      'The server confirmed the action, but the updated queue is unavailable. Refresh before continuing.',
      'O servidor confirmou a ação, mas a fila atualizada está indisponível. Atualize antes de continuar.',
    ),
    'session' => words(
      context,
      'Sign in again to access your assignments.',
      'Entre novamente para acessar suas entregas.',
    ),
    'signedout_local' => words(
      context,
      'Signed out on this device. Server logout was not confirmed.',
      'Sessão encerrada neste aparelho. O encerramento no servidor não foi confirmado.',
    ),
    'invalid' => words(
      context,
      'Request rejected. Check your details or delivery PIN.',
      'Solicitação recusada. Verifique seus dados ou o PIN de entrega.',
    ),
    'pin_invalid' => words(
      context,
      'The delivery PIN was not accepted. Ask the recipient to confirm it.',
      'O PIN de entrega não foi aceito. Peça ao destinatário para confirmá-lo.',
    ),
    'pin_locked' => words(
      context,
      'PIN attempts are locked. Wait 15 minutes or contact dispatch for assistance.',
      'Tentativas de PIN bloqueadas. Aguarde 15 minutos ou fale com a operação.',
    ),
    'conflict' => words(
      context,
      'Assignment changed on the server. Refresh before continuing.',
      'A entrega mudou no servidor. Atualize antes de continuar.',
    ),
    'missing' => words(
      context,
      'Assignment no longer available.',
      'Entrega não está mais disponível.',
    ),
    'limited' => words(
      context,
      'Too many requests. Wait before trying again.',
      'Muitas solicitações. Aguarde antes de tentar novamente.',
    ),
    _ => words(
      context,
      'Could not reach the service. No success has been confirmed.',
      'Não foi possível acessar o serviço. Nenhuma operação foi confirmada.',
    ),
  };

  String _state(String state) => switch (state) {
    'assigned' => words(context, 'Assigned', 'Designada'),
    'accepted' => words(context, 'Accepted', 'Aceita'),
    'out_for_delivery' => words(
      context,
      'Out for delivery',
      'Saiu para entrega',
    ),
    'exception' => words(context, 'Issue reported', 'Problema informado'),
    'returned' => words(context, 'Returned', 'Devolvida'),
    'declined' => words(context, 'Declined', 'Recusada'),
    'delivered' => words(context, 'Delivered', 'Entregue'),
    'cancelled' => words(context, 'Cancelled', 'Cancelada'),
    _ => words(context, 'Unknown status', 'Status desconhecido'),
  };

  String _action(String action) => switch (action) {
    'accept' => words(context, 'Accept delivery', 'Aceitar entrega'),
    'decline' => words(context, 'Decline', 'Recusar'),
    'start' => words(context, 'Confirm pickup', 'Confirmar coleta'),
    'complete' => words(context, 'Finish with PIN', 'Concluir com PIN'),
    'exception' => words(context, 'Report an issue', 'Informar problema'),
    'return' => words(
      context,
      'Confirm physical return',
      'Confirmar devolução física',
    ),
    _ => action,
  };

  Future<void> _command(Assignment row, String action) async {
    if (action == 'complete') {
      final pin = await showDialog<String>(
        context: context,
        builder: (context) => const _PinDialog(),
      );
      if (pin != null && mounted) await c.perform(row, action, {'pin': pin});
      return;
    }
    if (action == 'exception') {
      final reason = await showDialog<String>(
        context: context,
        builder: (context) => const _ExceptionDialog(),
      );
      if (reason != null && mounted) {
        await c.perform(row, action, {'reason': reason});
      }
      return;
    }
    final confirm = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(_action(action)),
        content: Text(switch (action) {
          'start' => words(
            context,
            'Confirm that you have physically collected the shipment. Arrange pickup with dispatch.',
            'Confirme que coletou fisicamente o pacote. Combine a coleta com a operação.',
          ),
          'return' => words(
            context,
            'Confirm only after physically returning the shipment to dispatch.',
            'Confirme apenas após devolver fisicamente o pacote à operação.',
          ),
          _ => words(
            context,
            'Confirm this action for your assigned delivery.',
            'Confirme esta ação para sua entrega designada.',
          ),
        }),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: Text(words(context, 'Cancel', 'Cancelar')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(words(context, 'Confirm', 'Confirmar')),
          ),
        ],
      ),
    );
    if (confirm == true && mounted) await c.perform(row, action);
  }

  void _help() => showDialog<void>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(words(context, 'Delivery help', 'Ajuda com entregas')),
      content: Text(
        words(
          context,
          'Contact your dispatch coordinator for pickup instructions, assignment changes, safety incidents or account help. Never share customer addresses or delivery PINs with anyone outside the delivery process. For a delivery problem, choose Report an issue on its card. In an emergency, contact local emergency services.',
          'Fale com o responsável pela operação para instruções de coleta, alterações de entrega, segurança ou ajuda com a conta. Não compartilhe endereços ou PINs fora do processo de entrega. Para um problema, escolha Informar problema no cartão. Em uma emergência, contate os serviços locais.',
        ),
      ),
      actions: [
        TextButton(
          onPressed: () async {
            final uri = Uri.https('marketlift.com.br', '/help');
            try {
              final opened = await launchUrl(
                uri,
                mode: LaunchMode.externalApplication,
              );
              if (!opened && context.mounted) {
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(
                    content: Text(
                      words(
                        context,
                        'Could not open help. Visit marketlift.com.br/help.',
                        'Não foi possível abrir a ajuda. Acesse marketlift.com.br/help.',
                      ),
                    ),
                  ),
                );
              }
            } catch (_) {
              if (context.mounted) {
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(
                    content: Text(
                      words(
                        context,
                        'Could not open help. Visit marketlift.com.br/help.',
                        'Não foi possível abrir a ajuda. Acesse marketlift.com.br/help.',
                      ),
                    ),
                  ),
                );
              }
            }
          },
          child: Text(words(context, 'Marketplace help', 'Ajuda Marketlift')),
        ),
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: Text(words(context, 'Close', 'Fechar')),
        ),
      ],
    ),
  );

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    c.removeListener(_controllerChanged);
    _refreshTimer?.cancel();
    _stopTracking();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!c.initialized) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    if (!c.signedIn && c.accountStatus != null) {
      return Scaffold(
        appBar: AppBar(
          title: Text(words(context, 'Courier access', 'Acesso de entregador')),
        ),
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 420),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Icon(
                      Icons.verified_user_outlined,
                      size: 56,
                      color: Theme.of(context).colorScheme.primary,
                    ),
                    const SizedBox(height: 16),
                    Text(
                      switch (c.accountStatus) {
                        'not_started' => words(
                          context,
                          'Apply for courier access',
                          'Solicite acesso de entregador',
                        ),
                        'pending' => words(
                          context,
                          'Application pending',
                          'Solicitação pendente',
                        ),
                        _ => words(
                          context,
                          'Courier access inactive',
                          'Acesso de entregador inativo',
                        ),
                      },
                      style: Theme.of(context).textTheme.headlineSmall,
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 16),
                    Text(
                      words(
                        context,
                        'An administrator must approve your courier account before you can see or accept assignments. Contact your dispatch coordinator for help.',
                        'Um administrador deve aprovar sua conta antes de você ver ou aceitar entregas. Fale com o responsável pela operação para obter ajuda.',
                      ),
                    ),
                    if (c.error != null) _Notice(text: _error(c.error)),
                    if (c.accountStatus == 'not_started')
                      FilledButton(
                        onPressed: c.busy ? null : c.requestOnboarding,
                        child: Text(
                          words(context, 'Request access', 'Solicitar acesso'),
                        ),
                      ),
                    OutlinedButton(
                      onPressed: c.busy ? null : c.initialize,
                      child: Text(
                        words(context, 'Check approval', 'Verificar aprovação'),
                      ),
                    ),
                    TextButton(
                      onPressed: c.busy ? null : c.logout,
                      child: Text(words(context, 'Sign out', 'Sair')),
                    ),
                    if (c.busy) const LinearProgressIndicator(),
                  ],
                ),
              ),
            ),
          ),
        ),
      );
    }
    if (!c.signedIn) {
      return _SignIn(
        controller: c,
        error: c.error == null ? null : _error(c.error),
      );
    }
    final disabled = c.busy || c.refreshing || !c.online || c.pending != null;
    return Scaffold(
      appBar: AppBar(
        title: Text(
          words(context, 'Marketlift Delivery', 'Marketlift Entregas'),
        ),
        actions: [
          IconButton(
            onPressed: _help,
            tooltip: words(context, 'Help', 'Ajuda'),
            icon: const Icon(Icons.help_outline),
          ),
          IconButton(
            onPressed: c.busy ? null : c.logout,
            tooltip: words(context, 'Sign out', 'Sair'),
            icon: const Icon(Icons.logout),
          ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            if (c.busy || c.refreshing) const LinearProgressIndicator(),
            Expanded(
              child: RefreshIndicator(
                onRefresh: c.refresh,
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.all(16),
                  children: [
                    if (c.error != null) _Notice(text: _error(c.error)),
                    if (!c.online)
                      _Notice(
                        text: words(
                          context,
                          'Connection or service unavailable • Last verified data only. Actions are disabled.',
                          'Conexão ou serviço indisponível • Últimos dados verificados. Ações desativadas.',
                        ),
                      ),
                    if (c.pending != null)
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                words(
                                  context,
                                  'Unconfirmed action',
                                  'Ação sem confirmação',
                                ),
                                style: Theme.of(context).textTheme.titleMedium,
                              ),
                              Text(
                                words(
                                  context,
                                  'Retry the same request, or check the server before discarding the local retry.',
                                  'Repita a mesma solicitação ou consulte o servidor antes de descartar a tentativa local.',
                                ),
                              ),
                              Wrap(
                                spacing: 12,
                                runSpacing: 8,
                                children: [
                                  FilledButton(
                                    onPressed: c.busy || c.refreshing
                                        ? null
                                        : c.retry,
                                    child: Text(
                                      words(
                                        context,
                                        'Retry request',
                                        'Tentar novamente',
                                      ),
                                    ),
                                  ),
                                  OutlinedButton(
                                    onPressed: c.busy || c.refreshing
                                        ? null
                                        : c.reconcile,
                                    child: Text(
                                      words(
                                        context,
                                        'Check server state',
                                        'Consultar servidor',
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ),
                    Card(
                      child: SwitchListTile(
                        title: Text(
                          words(
                            context,
                            'Available for assignments',
                            'Disponível para entregas',
                          ),
                        ),
                        subtitle: Text(
                          c.available
                              ? words(context, 'Available', 'Disponível')
                              : words(context, 'Unavailable', 'Indisponível'),
                        ),
                        value: c.available,
                        onChanged: disabled ? null : c.setAvailability,
                      ),
                    ),
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        ChoiceChip(
                          avatar: const Icon(Icons.local_shipping_outlined),
                          label: Text(words(context, 'Active', 'Ativas')),
                          selected: !c.history,
                          onSelected:
                              c.busy || c.refreshing || c.pending != null
                              ? null
                              : (_) => c.refresh(showHistory: false),
                        ),
                        ChoiceChip(
                          avatar: const Icon(Icons.history),
                          label: Text(words(context, 'History', 'Histórico')),
                          selected: c.history,
                          onSelected:
                              c.busy || c.refreshing || c.pending != null
                              ? null
                              : (_) => c.refresh(showHistory: true),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    if (_gpsError != null)
                      _Notice(
                        text: words(
                          context,
                          'Location unavailable or not confirmed. Check permission and network.',
                          'Localização indisponível ou não confirmada. Verifique a permissão e a conexão.',
                        ),
                      ),
                    if (c.items.isEmpty && !c.refreshing)
                      Padding(
                        padding: const EdgeInsets.all(32),
                        child: Column(
                          children: [
                            const Icon(Icons.inbox_outlined, size: 56),
                            const SizedBox(height: 12),
                            Text(
                              c.history
                                  ? words(
                                      context,
                                      'No delivery history',
                                      'Sem histórico de entregas',
                                    )
                                  : words(
                                      context,
                                      'No active assignments',
                                      'Sem entregas ativas',
                                    ),
                            ),
                            TextButton(
                              onPressed: c.busy ? null : c.refresh,
                              child: Text(
                                words(context, 'Refresh', 'Atualizar'),
                              ),
                            ),
                          ],
                        ),
                      ),
                    for (final row in c.items)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: Card(
                          child: Padding(
                            padding: const EdgeInsets.all(16),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  row.reference,
                                  style: Theme.of(context).textTheme.labelLarge,
                                ),
                                Text(
                                  row.title,
                                  style: Theme.of(context).textTheme.titleLarge,
                                ),
                                Text(
                                  '${words(context, 'Quantity', 'Quantidade')}: ${row.quantity}',
                                ),
                                Chip(label: Text(_state(row.state))),
                                if (row.changed != null)
                                  Text(
                                    '${words(context, 'Updated', 'Atualizada')}: ${MaterialLocalizations.of(context).formatShortDate(row.changed!.toLocal())} • ${MaterialLocalizations.of(context).formatTimeOfDay(TimeOfDay.fromDateTime(row.changed!.toLocal()))}',
                                  ),
                                if (!c.history &&
                                    row.pickupAddress.isNotEmpty) ...[
                                  const Divider(),
                                  Text(
                                    words(
                                      context,
                                      'Pickup address',
                                      'Endereço de coleta',
                                    ),
                                    style: Theme.of(context)
                                        .textTheme
                                        .titleSmall,
                                  ),
                                  SelectableText(row.pickupAddress),
                                  OutlinedButton.icon(
                                    onPressed: disabled
                                        ? null
                                        : () => _navigate(row.pickupAddress),
                                    icon: const Icon(Icons.directions_outlined),
                                    label: Text(
                                      words(
                                        context,
                                        'Pickup directions',
                                        'Rota de coleta',
                                      ),
                                    ),
                                  ),
                                ] else if (!c.history &&
                                    {
                                      'assigned',
                                      'accepted',
                                    }.contains(row.state))
                                  Text(
                                    words(
                                      context,
                                      'Arrange pickup with dispatch.',
                                      'Combine a coleta com a operação.',
                                    ),
                                  ),
                                if (!c.history && row.address.isNotEmpty) ...[
                                  const Divider(),
                                  Text(
                                    words(
                                      context,
                                      'Delivery address',
                                      'Endereço de entrega',
                                    ),
                                    style: Theme.of(context)
                                        .textTheme
                                        .titleSmall,
                                  ),
                                  SelectableText(row.address),
                                  OutlinedButton.icon(
                                    onPressed: disabled
                                        ? null
                                        : () => _navigate(row.address),
                                    icon: const Icon(Icons.directions_outlined),
                                    label: Text(
                                      words(
                                        context,
                                        'Open directions',
                                        'Abrir rota',
                                      ),
                                    ),
                                  ),
                                ],
                                if (!c.history && row.actions.isNotEmpty) ...[
                                  const SizedBox(height: 12),
                                  Wrap(
                                    spacing: 8,
                                    runSpacing: 8,
                                    children: [
                                      for (final a in [
                                        'accept',
                                        'decline',
                                        'start',
                                        'complete',
                                        'exception',
                                        'return',
                                      ])
                                        if (row.actions.contains(a))
                                          if ([
                                            'accept',
                                            'start',
                                            'complete',
                                          ].contains(a))
                                            FilledButton(
                                              onPressed: disabled
                                                  ? null
                                                  : () => _command(row, a),
                                              child: Text(_action(a)),
                                            )
                                          else
                                            OutlinedButton(
                                              onPressed: disabled
                                                  ? null
                                                  : () => _command(row, a),
                                              child: Text(_action(a)),
                                            ),
                                      if (row.actions.contains('location'))
                                        OutlinedButton.icon(
                                          onPressed: _trackedId == row.id
                                              ? () => setState(_stopTracking)
                                              : disabled
                                              ? null
                                              : () => _startTracking(row),
                                          icon: const Icon(
                                            Icons.location_on_outlined,
                                          ),
                                          label: Text(
                                            _trackedId == row.id
                                                ? words(
                                                    context,
                                                    'Stop sharing location',
                                                    'Parar localização',
                                                  )
                                                : words(
                                                    context,
                                                    'Share location',
                                                    'Compartilhar localização',
                                                  ),
                                          ),
                                        ),
                                    ],
                                  ),
                                  if (row.latestLocation != null)
                                    Text(
                                      words(
                                        context,
                                        'Location recorded by dispatch',
                                        'Localização registrada pela operação',
                                      ),
                                    ),
                                ],
                              ],
                            ),
                          ),
                        ),
                      ),
                    if (c.hasMore)
                      OutlinedButton(
                        onPressed: disabled
                            ? null
                            : () => c.refresh(append: true),
                        child: Text(
                          words(context, 'Load more', 'Carregar mais'),
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Notice extends StatelessWidget {
  const _Notice({required this.text});
  final String text;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: Card(
      color: Theme.of(context).colorScheme.errorContainer,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Text(
          text,
          style: TextStyle(
            color: Theme.of(context).colorScheme.onErrorContainer,
          ),
        ),
      ),
    ),
  );
}

class _SignIn extends StatefulWidget {
  const _SignIn({required this.controller, this.error});
  final CourierController controller;
  final String? error;
  @override
  State<_SignIn> createState() => _SignInState();
}

class _SignInState extends State<_SignIn> {
  final _identifier = TextEditingController();
  final _password = TextEditingController();
  final _form = GlobalKey<FormState>();
  @override
  void dispose() {
    _identifier.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    final password = _password.text;
    _password.clear();
    await widget.controller.login(_identifier.text.trim(), password);
  }

  Future<void> _openAccountPage({required bool create}) async {
    // This explicit browser handoff carries no identifiers, session cookies,
    // OAuth credentials, or app callback; the user signs in again here.
    final uri = Uri.https(
      'marketlift.com.br',
      create ? '/register' : '/forgot-password',
    );
    try {
      if (await launchUrl(uri, mode: LaunchMode.externalApplication)) return;
    } catch (_) {
      // A failed handoff is reported below, never as completed recovery.
    }
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          words(
            context,
            'Could not open the website. Visit marketlift.com.br in your browser.',
            'Não foi possível abrir o site. Acesse marketlift.com.br no navegador.',
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: Form(
              key: _form,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Icon(
                    Icons.local_shipping_outlined,
                    size: 64,
                    color: Theme.of(context).colorScheme.primary,
                  ),
                  const SizedBox(height: 24),
                  Text(
                    words(
                      context,
                      'Marketlift Delivery',
                      'Marketlift Entregas',
                    ),
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.headlineMedium,
                  ),
                  Text(
                    words(
                      context,
                      'Sign in with your Marketlift account. Courier access requires approval.',
                      'Entre com sua conta Marketlift. O acesso de entregador exige aprovação.',
                    ),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 24),
                  if (widget.error != null) _Notice(text: widget.error!),
                  TextFormField(
                    controller: _identifier,
                    enabled: !widget.controller.busy,
                    autofillHints: const [AutofillHints.username],
                    keyboardType: TextInputType.emailAddress,
                    decoration: InputDecoration(
                      border: const OutlineInputBorder(),
                      labelText: words(
                        context,
                        'Email or phone',
                        'E-mail ou telefone',
                      ),
                    ),
                    validator: (value) => value == null || value.trim().isEmpty
                        ? words(context, 'Required', 'Obrigatório')
                        : null,
                  ),
                  const SizedBox(height: 16),
                  TextFormField(
                    controller: _password,
                    enabled: !widget.controller.busy,
                    obscureText: true,
                    enableSuggestions: false,
                    autocorrect: false,
                    autofillHints: const [AutofillHints.password],
                    decoration: InputDecoration(
                      border: const OutlineInputBorder(),
                      labelText: words(context, 'Password', 'Senha'),
                    ),
                    validator: (value) => value == null || value.isEmpty
                        ? words(context, 'Required', 'Obrigatório')
                        : null,
                    onFieldSubmitted: (_) => _submit(),
                  ),
                  const SizedBox(height: 16),
                  FilledButton(
                    onPressed: widget.controller.busy ? null : _submit,
                    child: Text(words(context, 'Sign in', 'Entrar')),
                  ),
                  if (widget.controller.busy) const LinearProgressIndicator(),
                  const SizedBox(height: 8),
                  Text(
                    words(
                      context,
                      'Normally sign in with Google? Set a password on Marketlift, then return to this app.',
                      'Normalmente entra com o Google? Defina uma senha no Marketlift e volte a este app.',
                    ),
                    textAlign: TextAlign.center,
                  ),
                  TextButton(
                    onPressed: widget.controller.busy
                        ? null
                        : () => _openAccountPage(create: false),
                    child: Text(
                      words(
                        context,
                        'Set or reset password ↗',
                        'Definir ou redefinir senha ↗',
                      ),
                    ),
                  ),
                  TextButton(
                    onPressed: widget.controller.busy
                        ? null
                        : () => _openAccountPage(create: true),
                    child: Text(
                      words(
                        context,
                        'Create Marketlift account ↗',
                        'Criar conta Marketlift ↗',
                      ),
                    ),
                  ),
                  Text(
                    words(
                      context,
                      'Courier access questions? Contact your dispatch coordinator.',
                      'Dúvidas sobre o acesso de entregador? Fale com o responsável pela operação.',
                    ),
                    textAlign: TextAlign.center,
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

class _PinDialog extends StatefulWidget {
  const _PinDialog();
  @override
  State<_PinDialog> createState() => _PinDialogState();
}

class _PinDialogState extends State<_PinDialog> {
  final _pin = TextEditingController();
  @override
  void dispose() {
    _pin.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(words(context, 'Delivery PIN', 'PIN de entrega')),
    content: Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          words(
            context,
            'Ask the recipient for their delivery PIN only after handing over the shipment.',
            'Peça o PIN ao destinatário somente após entregar o pacote.',
          ),
        ),
        TextField(
          controller: _pin,
          keyboardType: TextInputType.number,
          obscureText: true,
          enableSuggestions: false,
          autocorrect: false,
          onChanged: (_) => setState(() {}),
          decoration: const InputDecoration(labelText: 'PIN'),
        ),
      ],
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: Text(words(context, 'Cancel', 'Cancelar')),
      ),
      FilledButton(
        onPressed: RegExp(r'^[0-9]{6}$').hasMatch(_pin.text)
            ? () => Navigator.pop(context, _pin.text)
            : null,
        child: Text(words(context, 'Confirm delivery', 'Confirmar entrega')),
      ),
    ],
  );
}

class _ExceptionDialog extends StatelessWidget {
  const _ExceptionDialog();
  @override
  Widget build(BuildContext context) => SimpleDialog(
    title: Text(
      words(context, 'Select delivery issue', 'Selecione o problema'),
    ),
    children: [
      for (final option in {
        'recipient_unavailable': words(
          context,
          'Recipient unavailable',
          'Destinatário ausente',
        ),
        'address_problem': words(
          context,
          'Address problem',
          'Problema no endereço',
        ),
        'refused': words(context, 'Recipient refused', 'Destinatário recusou'),
        'damaged': words(context, 'Shipment damaged', 'Pacote danificado'),
        'vehicle_problem': words(
          context,
          'Vehicle problem',
          'Problema no veículo',
        ),
        'safety': words(context, 'Safety issue', 'Problema de segurança'),
        'other': words(context, 'Other', 'Outro'),
      }.entries)
        SimpleDialogOption(
          onPressed: () => Navigator.pop(context, option.key),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Text(option.value),
          ),
        ),
    ],
  );
}
