import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';
import 'account_management.dart';
import 'delivery_progress.dart';
import '../core/payment_links.dart';

import 'package:url_launcher/url_launcher.dart';

class OrdersScreen extends StatefulWidget {
  const OrdersScreen({super.key, this.seller = false});
  final bool seller;
  @override
  State<OrdersScreen> createState() => _OrdersScreenState();
}

class _OrdersScreenState extends State<OrdersScreen> {
  Future<List<Map<String, dynamic>>>? future;
  String? _loadedForAccount;
  Future<void> refresh() async {
    final repository = context.read<MarketliftState>().repository;
    setState(() => future = repository.orders(seller: widget.seller));
    await future;
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<MarketliftState>();
    if (_loadedForAccount != state.account?.id) {
      _loadedForAccount = state.account?.id;
      future = state.signedIn
          ? state.repository.orders(seller: widget.seller)
          : Future.value(<Map<String, dynamic>>[]);
    }
    return Scaffold(
      appBar: AppBar(
        title: Text(
          widget.seller
              ? state.t('Pedidos recebidos', 'Seller orders')
              : state.t('Meus pedidos', 'My orders'),
        ),
      ),
      body: !state.signedIn
          ? Center(
              child: FilledButton(
                onPressed: () => context.push('/sign-in'),
                child: Text(state.t('Entrar', 'Sign in')),
              ),
            )
          : RefreshIndicator(
              onRefresh: refresh,
              child: AsyncPanel<List<Map<String, dynamic>>>(
                future: future!,
                builder: (context, orders) => orders.isEmpty
                    ? emptyState(
                        context,
                        Icons.receipt_long_outlined,
                        state.t('Nenhum pedido', 'No orders'),
                        state.t(
                          'Seus pedidos aparecerão aqui.',
                          'Your orders will appear here.',
                        ),
                      )
                    : ListView.separated(
                        padding: const EdgeInsets.all(14),
                        itemCount: orders.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 8),
                        itemBuilder: (context, index) {
                          final order = orders[index];
                          final snapshot = objectOf(order['listingSnapshot']);
                          final shipment = objectOf(order['shipment']);
                          final price = numberOf(order['totalCents']) / 100;
                          final status = textOf(order['status'], 'pending');
                          // Local-delivery confirmation requires the rider PIN.
                          // Completed/delivered orders cannot be confirmed twice.
                          final canConfirmReceipt =
                              !widget.seller &&
                              textOf(order['fulfillmentMethod']) !=
                                  'local_delivery' &&
                              ['shipped', 'out_for_delivery'].contains(status);
                          return Card(
                            child: Padding(
                              padding: const EdgeInsets.all(13),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          textOf(
                                            snapshot['title'],
                                            'Marketplace order',
                                          ),
                                          maxLines: 2,
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      Chip(
                                        label: Text(
                                          status.replaceAll('_', ' '),
                                        ),
                                      ),
                                    ],
                                  ),
                                  Text(
                                    'Order ${textOf(order['reference'])}',
                                    style: const TextStyle(
                                      fontSize: 11,
                                      color: Colors.blueGrey,
                                    ),
                                  ),
                                  const SizedBox(height: 8),
                                  Text(
                                    money(
                                      price,
                                      currency: textOf(
                                        order['currency'],
                                        'BRL',
                                      ),
                                    ),
                                    style: const TextStyle(
                                      color: electric,
                                      fontSize: 17,
                                      fontWeight: FontWeight.bold,
                                    ),
                                  ),
                                  if (shipment.isNotEmpty)
                                    Text(
                                      'Shipping: ${textOf(shipment['status'])}',
                                      style: const TextStyle(fontSize: 12),
                                    ),
                                  if (textOf(
                                    shipment['trackingCode'],
                                  ).isNotEmpty)
                                    SelectableText(
                                      '${textOf(shipment['carrier'])}: ${shipment['trackingCode']}',
                                    ),
                                  if (!widget.seller &&
                                      textOf(
                                        shipment['deliveryPin'],
                                      ).isNotEmpty)
                                    Text(
                                      '${state.t('Código de entrega', 'Delivery PIN')}: ${shipment['deliveryPin']}',
                                    ),
                                  if (order['fulfillmentMethod'] ==
                                      'local_delivery')
                                    DeliveryProgressPanel(
                                      key: ValueKey(
                                        '${state.accountGeneration}:${state.account?.id}:${order['id']}:${widget.seller}',
                                      ),
                                      orderId: textOf(order['id']),
                                      seller: widget.seller,
                                    ),
                                  Wrap(
                                    spacing: 8,
                                    children: [
                                      if (status == 'pending_payment')
                                        TextButton(
                                          onPressed: () async {
                                            try {
                                              await state.repository
                                                  .refreshOrderPayment(
                                                    textOf(order['id']),
                                                  );
                                              if (mounted) refresh();
                                            } catch (e) {
                                              if (context.mounted)
                                                showError(context, e);
                                            }
                                          },
                                          child: Text(
                                            state.t(
                                              'Atualizar pagamento',
                                              'Refresh payment',
                                            ),
                                          ),
                                        ),
                                      if (!widget.seller &&
                                          status == 'pending_payment')
                                        TextButton(
                                          onPressed: () async {
                                            try {
                                              final uri = Uri.tryParse(
                                                textOf(
                                                  objectOf(
                                                    objectOf(
                                                      order['payment'],
                                                    )['checkoutData'],
                                                  )['checkout_url'],
                                                ),
                                              );
                                              if (uri == null ||
                                                  !isPaymentLink(uri))
                                                throw Exception(
                                                  'Link indisponível / Payment link unavailable',
                                                );
                                              if (!await launchUrl(
                                                uri,
                                                mode: LaunchMode
                                                    .externalApplication,
                                              ))
                                                throw Exception(
                                                  'Could not open payment',
                                                );
                                            } catch (e) {
                                              if (context.mounted)
                                                showError(context, e);
                                            }
                                          },
                                          child: Text(
                                            state.t(
                                              'Continuar pagamento',
                                              'Resume payment',
                                            ),
                                          ),
                                        ),
                                      if (widget.seller && status == 'paid')
                                        TextButton(
                                          onPressed: () async {
                                            try {
                                              await state.repository
                                                  .processOrder(
                                                    textOf(order['id']),
                                                  );
                                              if (mounted) refresh();
                                            } catch (e) {
                                              if (context.mounted)
                                                showError(context, e);
                                            }
                                          },
                                          child: Text(
                                            state.t(
                                              'Preparar pedido',
                                              'Process order',
                                            ),
                                          ),
                                        ),
                                      if (widget.seller &&
                                          order['fulfillmentMethod'] ==
                                              'local_delivery' &&
                                          [
                                            'processing',
                                            'awaiting_seller',
                                          ].contains(status))
                                        TextButton(
                                          onPressed: () async {
                                            try {
                                              await state.repository.shipOrder(
                                                textOf(order['id']),
                                                'Entrega local',
                                                'local-delivery',
                                              );
                                              if (mounted) refresh();
                                            } catch (e) {
                                              if (context.mounted) {
                                                showError(context, e);
                                              }
                                            }
                                          },
                                          child: Text(
                                            state.t(
                                              'Pronto para o entregador',
                                              'Ready for courier',
                                            ),
                                          ),
                                        ),
                                      if (widget.seller &&
                                          [
                                            'paid',
                                            'processing',
                                          ].contains(status) &&
                                          order['fulfillmentMethod'] ==
                                              'shipping')
                                        TextButton(
                                          onPressed: () async {
                                            await Navigator.push(
                                              context,
                                              MaterialPageRoute<void>(
                                                builder: (c) => ActionForm(
                                                  title: state.t(
                                                    'Informar envio',
                                                    'Mark shipped',
                                                  ),
                                                  fields: const [
                                                    'carrier',
                                                    'tracking',
                                                  ],
                                                  labels: const {
                                                    'carrier':
                                                        'Transportadora / Carrier',
                                                    'tracking':
                                                        'Rastreio / Tracking code',
                                                  },
                                                  validators: {
                                                    'carrier': requiredText,
                                                    'tracking': requiredText,
                                                  },
                                                  submit: (v) async {
                                                    await state.repository
                                                        .shipOrder(
                                                          textOf(order['id']),
                                                          v['carrier']!.trim(),
                                                          v['tracking']!.trim(),
                                                        );
                                                    if (c.mounted)
                                                      Navigator.pop(c);
                                                  },
                                                ),
                                              ),
                                            );
                                            if (mounted) refresh();
                                          },
                                          child: Text(
                                            state.t(
                                              'Informar envio',
                                              'Mark shipped',
                                            ),
                                          ),
                                        ),
                                      if (!widget.seller &&
                                          [
                                            'paid',
                                            'processing',
                                            'shipped',
                                            'out_for_delivery',
                                            'delivered',
                                          ].contains(status))
                                        TextButton(
                                          onPressed: () async {
                                            await Navigator.push(
                                              context,
                                              MaterialPageRoute<void>(
                                                builder: (c) => ActionForm(
                                                  title: state.t(
                                                    'Abrir disputa',
                                                    'Open dispute',
                                                  ),
                                                  fields: const [
                                                    'reason',
                                                    'description',
                                                  ],
                                                  labels: const {
                                                    'reason': 'Motivo / Reason',
                                                    'description':
                                                        'Descrição / Description',
                                                  },
                                                  validators: {
                                                    'reason': requiredText,
                                                    'description': requiredText,
                                                  },
                                                  submit: (v) async {
                                                    await state.repository
                                                        .openDispute(
                                                          textOf(order['id']),
                                                          v['reason']!.trim(),
                                                          v['description']!
                                                              .trim(),
                                                        );
                                                    if (c.mounted)
                                                      Navigator.pop(c);
                                                  },
                                                ),
                                              ),
                                            );
                                            if (mounted) refresh();
                                          },
                                          child: Text(
                                            state.t(
                                              'Abrir disputa',
                                              'Open dispute',
                                            ),
                                          ),
                                        ),
                                    ],
                                  ),
                                  if (canConfirmReceipt) ...[
                                    const SizedBox(height: 12),
                                    FilledButton.icon(
                                      onPressed: () async {
                                        final yes = await showDialog<bool>(
                                          context: context,
                                          builder: (dialog) => AlertDialog(
                                            title: const Text(
                                              'Confirm received?',
                                            ),
                                            content: const Text(
                                              'Confirm only after physically receiving and '
                                              'inspecting the item.',
                                            ),
                                            actions: [
                                              TextButton(
                                                onPressed: () => Navigator.pop(
                                                  dialog,
                                                  false,
                                                ),
                                                child: const Text('Cancel'),
                                              ),
                                              FilledButton(
                                                onPressed: () =>
                                                    Navigator.pop(dialog, true),
                                                child: const Text(
                                                  'Confirm received',
                                                ),
                                              ),
                                            ],
                                          ),
                                        );
                                        if (yes != true || !context.mounted) {
                                          return;
                                        }
                                        try {
                                          await state.repository
                                              .confirmReceived(
                                                textOf(order['id']),
                                              );
                                          if (context.mounted) refresh();
                                        } catch (error) {
                                          if (context.mounted) {
                                            showError(context, error);
                                          }
                                        }
                                      },
                                      icon: const Icon(
                                        Icons.inventory_2_outlined,
                                      ),
                                      label: Text(
                                        state.t(
                                          'Confirmar recebimento',
                                          'Confirm received',
                                        ),
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                          );
                        },
                      ),
              ),
            ),
    );
  }
}
