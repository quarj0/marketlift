import 'dart:math';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/marketlift_api.dart';
import '../core/payment_links.dart';
import '../core/checkout_address.dart';
import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';

/// The app never accepts raw card numbers. Stripe's external hosted checkout
/// completes payment, and webhook-confirmed server orders remain authoritative.
class CheckoutScreen extends StatefulWidget {
  const CheckoutScreen({required this.listingId, super.key});
  final String listingId;

  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends State<CheckoutScreen> {
  final _form = GlobalKey<FormState>();
  final _address = <String, TextEditingController>{
    for (final key in [
      'street',
      'number',
      'district',
      'city',
      'state',
      'zipCode',
    ])
      key: TextEditingController(),
  };
  Future<Map<String, dynamic>>? _commerce;
  Future<Map<String, dynamic>>? _quote;
  String? _fulfillment;
  String _payment = 'pix';
  String? _key;
  bool _busy = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _commerce ??= context.read<MarketliftState>().repository.listingCommerce(
      widget.listingId,
    );
  }

  @override
  void dispose() {
    for (final control in _address.values) {
      control.dispose();
    }
    super.dispose();
  }

  void _chooseFulfillment(String value) {
    setState(() {
      _fulfillment = value;
      _key = null;
      _quote = context.read<MarketliftState>().repository.checkoutQuote(
        widget.listingId,
        value,
      );
    });
  }

  String _newKey() {
    final random = Random.secure();
    final bits = List<int>.generate(20, (_) => random.nextInt(256));
    return bits.map((value) => value.toRadixString(16).padLeft(2, '0')).join();
  }

  Future<void> _placeOrder(String countryCode) async {
    if (_fulfillment == null || _busy) return;
    if (_fulfillment != 'pickup' && !_form.currentState!.validate()) return;
    setState(() => _busy = true);
    try {
      try {
        final quote = _quote;
        if (quote == null) throw MarketliftFailure('Choose a delivery method.');
        await quote; // Never open a payment order without a valid server quote.
      } catch (error) {
        if (mounted) showError(context, error);
        return;
      }
      if (!mounted) return;
      final accepted = await showDialog<bool>(
        context: context,
        builder: (dialog) => AlertDialog(
          title: const Text('Continue to secure payment?'),
          content: const Text(
            'The order will be created with your selected '
            'fulfillment and payment method. Payment is completed '
            'on the payment provider, outside Marketlift. You are not charged by this button.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialog, false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialog, true),
              child: const Text('Continue'),
            ),
          ],
        ),
      );
      if (accepted != true || !mounted) return;
      try {
        _key ??= _newKey();
        final result = await context
            .read<MarketliftState>()
            .repository
            .createCheckout(
              listingId: widget.listingId,
              fulfillment: _fulfillment!,
              paymentMethod: _payment,
              idempotencyKey: _key!,
              shippingAddress: _fulfillment == 'pickup'
                  ? const {}
                  : {
                      ..._address.map(
                        (key, controller) =>
                            MapEntry(key, controller.text.trim()),
                      ),
                      'zipCode': countryCode == 'GH'
                          ? _address['zipCode']!.text.trim()
                          : _address['zipCode']!.text.replaceAll(
                              RegExp(r'\D'),
                              '',
                            ),
                      'country': countryCode,
                    },
            );
        final payment = objectOf(result['payment']);
        final checkoutUrl = textOf(
          objectOf(payment['checkoutData'])['checkout_url'],
        );
        final uri = Uri.tryParse(checkoutUrl);
        if (uri == null || !isListingCheckoutLink(uri, countryCode)) {
          throw MarketliftFailure(
            'A secure payment link was not returned. '
            'Check your order history; do not submit another payment.',
          );
        }
        final opened = await launchUrl(
          uri,
          mode: LaunchMode.externalApplication,
        );
        if (!opened) {
          throw MarketliftFailure(
            'Could not open checkout. '
            'Check your order history before trying again.',
          );
        }
        if (mounted) context.go('/orders');
      } catch (error) {
        if (mounted) showError(context, error);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<MarketliftState>();
    return Scaffold(
      appBar: AppBar(
        title: Text(state.t('Pagamento seguro', 'Secure checkout')),
      ),
      body: !state.signedIn
          ? Center(
              child: FilledButton(
                onPressed: () => context.push('/sign-in'),
                child: Text(state.t('Entrar para comprar', 'Sign in to buy')),
              ),
            )
          : FutureBuilder<Map<String, dynamic>>(
              future: _commerce,
              builder: (context, snapshot) {
                if (snapshot.hasError) {
                  return Center(
                    child: TextButton(
                      onPressed: () => setState(
                        () => _commerce = state.repository.listingCommerce(
                          widget.listingId,
                        ),
                      ),
                      child: const Text('Checkout unavailable — Retry'),
                    ),
                  );
                }
                if (!snapshot.hasData) {
                  return const Center(
                    child: CircularProgressIndicator.adaptive(),
                  );
                }
                final data = snapshot.data!;
                if (data['checkoutEnabled'] != true) {
                  return emptyState(
                    context,
                    Icons.shopping_bag_outlined,
                    state.t(
                      'Compra online indisponível',
                      'Online checkout unavailable',
                    ),
                    state.t(
                      'Negocie com o vendedor pelo chat.',
                      'Contact the seller to arrange the transaction.',
                    ),
                  );
                }
                final currency = textOf(data['currency'], 'BRL');
                final countryCode = currency == 'GHS' ? 'GH' : 'BR';
                final payments = currency == 'GHS'
                    ? ['mobile_money', 'card']
                    : ['card'];
                if (!payments.contains(_payment)) _payment = payments.first;
                final methods =
                    (data['fulfillmentMethods'] as List<dynamic>? ?? [])
                        .map((item) => item.toString())
                        .toList();
                return Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 570),
                    child: ListView(
                      padding: const EdgeInsets.all(18),
                      children: [
                        SectionHeading(state.t('Entrega', 'Fulfillment')),
                        ...methods.map(
                          (method) => RadioListTile<String>(
                            title: Text(switch (method) {
                              'pickup' => state.t('Retirada', 'Pickup'),
                              'shipping' => state.t('Envio', 'Shipping'),
                              'local_delivery' => state.t(
                                'Entrega na mesma cidade',
                                'Same-city delivery',
                              ),
                              _ => method,
                            }),
                            subtitle: method == 'local_delivery'
                                ? Text(
                                    state.t(
                                      'Você paga o pedido. O vendedor prepara o item e um entregador leva até o seu endereço. Acompanhe o status neste app.',
                                      'You pay for the order. The seller prepares the item and a courier brings it to your address. Track the status in this app.',
                                    ),
                                  )
                                : null,
                            value: method,
                            groupValue: _fulfillment,
                            onChanged: _busy
                                ? null
                                : (value) {
                                    if (value != null)
                                      _chooseFulfillment(value);
                                  },
                          ),
                        ),
                        if (_fulfillment != null &&
                            _fulfillment != 'pickup') ...[
                          const SizedBox(height: 12),
                          SectionHeading(
                            state.t('Endereço de entrega', 'Delivery address'),
                          ),
                          Form(
                            key: _form,
                            child: Column(
                              children: [
                                for (final item in _address.entries)
                                  Padding(
                                    padding: const EdgeInsets.only(bottom: 10),
                                    child: TextFormField(
                                      key: ValueKey(
                                        'checkout-address-${item.key}',
                                      ),
                                      controller: item.value,
                                      enabled: !_busy,
                                      textCapitalization:
                                          TextCapitalization.words,
                                      decoration: InputDecoration(
                                        labelText: switch (item.key) {
                                          'street' => 'Rua / Street',
                                          'number' =>
                                            countryCode == 'GH'
                                                ? 'Building/house number (optional)'
                                                : 'Número / Number',
                                          'district' => 'Bairro / District',
                                          'city' => 'Cidade / City',
                                          'state' =>
                                            countryCode == 'GH'
                                                ? 'Region'
                                                : 'Estado / UF',
                                          'zipCode' =>
                                            countryCode == 'GH'
                                                ? 'Postal code (optional)'
                                                : 'CEP',
                                          _ => item.key,
                                        },
                                      ),
                                      onChanged: (_) => _key = null,
                                      validator: (raw) =>
                                          validateCheckoutAddress(
                                            countryCode,
                                            item.key,
                                            raw ?? '',
                                          ),
                                    ),
                                  ),
                              ],
                            ),
                          ),
                        ],
                        if (_quote != null)
                          FutureBuilder<Map<String, dynamic>>(
                            future: _quote,
                            builder: (context, quote) {
                              if (quote.hasError) {
                                return Text(
                                  'Could not calculate total: ${quote.error}',
                                  style: TextStyle(
                                    color: Theme.of(context).colorScheme.error,
                                  ),
                                );
                              }
                              if (!quote.hasData)
                                return const LinearProgressIndicator();
                              return Card(
                                child: ListTile(
                                  title: Text(
                                    state.t(
                                      'Total estimado',
                                      'Estimated total',
                                    ),
                                  ),
                                  subtitle: Text(
                                    textOf(quote.data!['currency']),
                                  ),
                                  trailing: Text(
                                    money(
                                      numberOf(quote.data!['totalCents']) / 100,
                                    ),
                                  ),
                                ),
                              );
                            },
                          ),
                        const SizedBox(height: 15),
                        SectionHeading(
                          state.t('Forma de pagamento', 'Payment method'),
                        ),
                        SegmentedButton<String>(
                          selected: {_payment},
                          segments: payments
                              .map(
                                (method) => ButtonSegment(
                                  value: method,
                                  label: Text(
                                    method == 'mobile_money'
                                        ? 'Mobile money'
                                        : 'Card',
                                  ),
                                ),
                              )
                              .toList(),
                          onSelectionChanged: _busy
                              ? null
                              : (values) => setState(() {
                                  _payment = values.first;
                                  _key = null;
                                }),
                        ),
                        const SizedBox(height: 20),
                        FilledButton.icon(
                          onPressed: _busy || _fulfillment == null
                              ? null
                              : () => _placeOrder(countryCode),
                          icon: const Icon(Icons.lock_outline),
                          label: Text(
                            _busy
                                ? 'Creating order...'
                                : state.t(
                                    'Continuar ao pagamento',
                                    'Continue to payment',
                                  ),
                          ),
                        ),
                        const SizedBox(height: 10),
                        const Text(
                          'Payment is only confirmed when the server '
                          'receives payment confirmation. Check Orders for status. '
                          'Never send card details over marketplace chat.',
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
    );
  }
}
