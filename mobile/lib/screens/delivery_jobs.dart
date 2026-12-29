import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';

class DeliveryJobsScreen extends StatefulWidget {
  const DeliveryJobsScreen({super.key});

  @override
  State<DeliveryJobsScreen> createState() => _DeliveryJobsScreenState();
}

class _DeliveryJobsScreenState extends State<DeliveryJobsScreen> {
  Future<({Map<String, dynamic>? rider, List<Map<String, dynamic>> orders})>?
  future;

  Future<({Map<String, dynamic>? rider, List<Map<String, dynamic>> orders})>
  load() async {
    final repo = context.read<MarketliftState>().repository;
    final rider = await repo.deliveryRider();
    if (rider == null || rider['active'] != true) {
      return (rider: rider, orders: const <Map<String, dynamic>>[]);
    }
    return (rider: rider, orders: await repo.deliveryOrders());
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    future ??= load();
    return Scaffold(
      appBar: AppBar(title: Text(app.t('Minhas entregas', 'My deliveries'))),
      body: !app.signedIn
          ? Center(
              child: FilledButton(
                onPressed: () => context.push('/sign-in'),
                child: Text(app.t('Entrar', 'Sign in')),
              ),
            )
          : RefreshIndicator(
              onRefresh: () async {
                final next = load();
                setState(() => future = next);
                await next;
              },
              child: FutureBuilder(
                future: future,
                builder: (context, snapshot) {
                  if (snapshot.connectionState != ConnectionState.done) {
                    return const Center(
                      child: CircularProgressIndicator.adaptive(),
                    );
                  }
                  if (snapshot.hasError) {
                    return ListView(
                      children: [
                        Padding(
                          padding: const EdgeInsets.all(24),
                          child: Text(snapshot.error.toString()),
                        ),
                      ],
                    );
                  }
                  final rider = snapshot.data?.rider;
                  if (rider == null || rider['active'] != true) {
                    return ListView(
                      padding: const EdgeInsets.all(24),
                      children: [
                        Text(
                          app.t(
                            'Acesso de entregador indisponível',
                            'Rider access unavailable',
                          ),
                          style: const TextStyle(
                            fontSize: 22,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          app.t(
                            'Esta conta não está habilitada como entregador Marketlift. O acesso é concedido e revogado pelo administrador.',
                            'This account is not enabled as a Marketlift rider. Rider access is granted and revoked by an administrator.',
                          ),
                        ),
                      ],
                    );
                  }
                  final orders = [...?snapshot.data?.orders]
                    ..sort((a, b) {
                      int rank(String status) => switch (status) {
                        'out_for_delivery' => 0,
                        'shipped' => 1,
                        'processing' => 2,
                        _ => 3,
                      };
                      return rank(
                        textOf(a['status']),
                      ).compareTo(rank(textOf(b['status'])));
                    });
                  if (orders.isEmpty) {
                    return ListView(
                      padding: const EdgeInsets.all(24),
                      children: [
                        Text(
                          app.t(
                            'Nenhuma entrega pendente',
                            'No pending deliveries',
                          ),
                          style: const TextStyle(
                            fontSize: 22,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          app.t(
                            'Novas entregas atribuídas aparecerão aqui.',
                            'New assigned deliveries will appear here.',
                          ),
                        ),
                      ],
                    );
                  }
                  return ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      Text(
                        app.t(
                          'Uma entrega por vez, na mesma cidade. Abra o mapa, retire o item e confirme com o PIN do comprador. Este app não faz corridas de passageiros.',
                          'One same-city delivery at a time. Open the map, collect the item, and confirm with the buyer PIN. This app does not carry passengers.',
                        ),
                      ),
                      const SizedBox(height: 12),
                      for (final order in orders)
                        _DeliveryJobCard(
                          order: order,
                          onChanged: () => setState(() => future = load()),
                        ),
                    ],
                  );
                },
              ),
            ),
    );
  }
}

class _DeliveryJobCard extends StatefulWidget {
  const _DeliveryJobCard({required this.order, required this.onChanged});
  final Map<String, dynamic> order;
  final VoidCallback onChanged;

  @override
  State<_DeliveryJobCard> createState() => _DeliveryJobCardState();
}

class _DeliveryJobCardState extends State<_DeliveryJobCard> {
  final pin = TextEditingController();
  bool busy = false;

  @override
  void dispose() {
    pin.dispose();
    super.dispose();
  }

  Future<void> run(Future<void> Function() action) async {
    setState(() => busy = true);
    try {
      await action();
      pin.clear();
      widget.onChanged();
    } catch (error) {
      if (mounted) showError(context, error);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    final order = widget.order;
    final status = textOf(order['status']);
    final snapshot = objectOf(order['listingSnapshot']);
    final address = objectOf(order['shippingAddress']);
    final destination =
        [
              address['street'],
              address['number'],
              address['district'],
              address['city'],
              address['state'],
              address['postalCode'] ?? address['cep'],
            ]
            .map((part) => part == null ? '' : '$part')
            .where((part) => part.trim().isNotEmpty)
            .join(', ');
    final canStart = status == 'processing' || status == 'shipped';
    final canConfirm = status == 'out_for_delivery';
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              textOf(order['reference']),
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w800,
                color: electric,
              ),
            ),
            Text(
              textOf(snapshot['title'], textOf(order['reference'])),
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 4),
            Text(status.replaceAll('_', ' ')),
            if (destination.isNotEmpty) ...[
              const SizedBox(height: 8),
              Text(app.t('Destino', 'Destination')),
              Text(destination),
              TextButton.icon(
                onPressed: () async {
                  final url = Uri.https('www.google.com', '/maps/search/', {
                    'api': '1',
                    'query': destination,
                  });
                  if (!await launchUrl(
                    url,
                    mode: LaunchMode.externalApplication,
                  )) {
                    if (context.mounted) {
                      showError(
                        context,
                        app.t('Mapa indisponível.', 'Map is unavailable.'),
                      );
                    }
                  }
                },
                icon: const Icon(Icons.map_outlined),
                label: Text(app.t('Abrir no mapa', 'Open in Maps')),
              ),
            ],
            if (canStart) ...[
              const SizedBox(height: 8),
              Text(
                app.t(
                  'Inicie a entrega apenas quando estiver com o pacote.',
                  'Start delivery only when you have the package.',
                ),
              ),
              const SizedBox(height: 8),
              FilledButton(
                onPressed: busy
                    ? null
                    : () => run(
                        () => context
                            .read<MarketliftState>()
                            .repository
                            .startDelivery(textOf(order['id'])),
                      ),
                child: Text(app.t('Iniciar entrega', 'Start delivery')),
              ),
            ],
            if (canConfirm) ...[
              const SizedBox(height: 8),
              Text(
                app.t(
                  'Depois de entregar o produto, peça ao comprador o PIN de seis dígitos exibido no pedido. Você nunca deve receber o PIN antes da entrega.',
                  'After handing over the item, ask the buyer for the six-digit PIN shown in their order. Never ask for the PIN before delivery.',
                ),
              ),
              TextField(
                controller: pin,
                keyboardType: TextInputType.number,
                maxLength: 6,
                inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                onChanged: (_) => setState(() {}),
                decoration: InputDecoration(
                  labelText: app.t('PIN do comprador', 'Buyer PIN'),
                ),
              ),
              FilledButton(
                onPressed: busy || pin.text.length != 6
                    ? null
                    : () => run(
                        () => context
                            .read<MarketliftState>()
                            .repository
                            .confirmDeliveryPin(textOf(order['id']), pin.text),
                      ),
                child: Text(
                  app.t(
                    'Confirmar entrega concluída',
                    'Confirm successful handoff',
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
