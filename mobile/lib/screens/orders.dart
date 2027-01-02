import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';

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

  Future<void> confirmReceived(Map<String, dynamic> order) async {
    final state = context.read<MarketliftState>();
    final yes = await confirmDialog(
      context,
      title: 'Confirm received?',
      message:
          'Confirm only after physically receiving and inspecting the item.',
      confirm: 'Confirm received',
    );
    if (!yes || !mounted) return;
    try {
      await state.repository.confirmReceived(textOf(order['id']));
      if (mounted) refresh();
    } catch (error) {
      if (mounted) showError(context, error);
    }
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
          ? SignInPrompt(
              icon: Icons.receipt_long_outlined,
              title: state.t('Seus pedidos', 'Your orders'),
              description: state.t(
                'Entre para acompanhar pedidos.',
                'Sign in to track your orders.',
              ),
            )
          : RefreshIndicator(
              onRefresh: refresh,
              child: AsyncPanel<List<Map<String, dynamic>>>(
                future: future!,
                builder: (context, orders) => orders.isEmpty
                    ? ListView(
                        children: [
                          emptyState(
                            context,
                            Icons.receipt_long_outlined,
                            state.t('Nenhum pedido', 'No orders'),
                            state.t(
                              'Seus pedidos aparecerão aqui.',
                              'Your orders will appear here.',
                            ),
                          ),
                        ],
                      )
                    : ListView.separated(
                        padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
                        itemCount: orders.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 12),
                        itemBuilder: (context, index) {
                          final order = orders[index];
                          final snapshot = objectOf(order['listingSnapshot']);
                          final shipment = objectOf(order['shipment']);
                          final price = numberOf(order['totalCents']) / 100;
                          final status = textOf(order['status'], 'pending');
                          // Local-delivery confirmation requires the rider PIN.
                          final canConfirmReceipt =
                              !widget.seller &&
                              textOf(order['fulfillmentMethod']) !=
                                  'local_delivery' &&
                              ['shipped', 'out_for_delivery'].contains(status);
                          return Panel(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Expanded(
                                      child: Text(
                                        textOf(
                                          snapshot['title'],
                                          'Marketplace order',
                                        ),
                                        maxLines: 2,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w700,
                                          fontSize: 15.5,
                                        ),
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    StatusPill(
                                      status.replaceAll('_', ' '),
                                      tone: toneForStatus(status),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  'Order ${textOf(order['reference'])}',
                                  style: TextStyle(
                                    fontSize: 12,
                                    color: context.muted,
                                  ),
                                ),
                                const SizedBox(height: 12),
                                Text(
                                  money(price),
                                  style: TextStyle(
                                    color: context.brand,
                                    fontSize: 20,
                                    fontWeight: FontWeight.w800,
                                    letterSpacing: -0.4,
                                  ),
                                ),
                                if (shipment.isNotEmpty) ...[
                                  const SizedBox(height: 8),
                                  Row(
                                    children: [
                                      Icon(
                                        Icons.local_shipping_outlined,
                                        size: 16,
                                        color: context.muted,
                                      ),
                                      const SizedBox(width: 6),
                                      Text(
                                        'Shipping: ${textOf(shipment['status'])}',
                                        style: TextStyle(
                                          fontSize: 12.5,
                                          color: context.muted,
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                                if (canConfirmReceipt) ...[
                                  const SizedBox(height: 14),
                                  FilledButton.icon(
                                    onPressed: () => confirmReceived(order),
                                    icon: const Icon(Icons.inventory_2_outlined),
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
                          );
                        },
                      ),
              ),
            ),
    );
  }
}
