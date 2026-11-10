import 'dart:math';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/marketlift_api.dart';
import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';

/// Hosted checkout is provided by Stripe (Brazil) or Paystack (Ghana).
/// The app never handles card details; verified server events are authoritative.
class CheckoutScreen extends StatefulWidget {
  const CheckoutScreen({required this.listingId, super.key});
  final String listingId;

  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends State<CheckoutScreen> {
  final _form = GlobalKey<FormState>();
  final _address = <String, TextEditingController>{
    for (final key in ['street', 'number', 'district', 'city', 'state', 'zipCode'])
      key: TextEditingController(),
  };
  Future<Map<String, dynamic>>? _commerce;
  Future<Map<String, dynamic>>? _quote;
  String? _fulfillment;
  String _payment = 'pix';
  bool _isGhana = false;
  String? _key;
  bool _busy = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _commerce ??= context.read<MarketliftState>()
        .repository.listingCommerce(widget.listingId);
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
      _quote = context.read<MarketliftState>()
          .repository.checkoutQuote(widget.listingId, value);
    });
  }

  String _newKey() {
    final random = Random.secure();
    final bits = List<int>.generate(20, (_) => random.nextInt(256));
    return bits.map((value) => value.toRadixString(16).padLeft(2, '0')).join();
  }

  Future<void> _placeOrder() async {
    if (_fulfillment == null || _busy) return;
    if (_fulfillment != 'pickup' && !_form.currentState!.validate()) return;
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
        content: Text('The order will be created with your selected '
          'fulfillment and payment method. Payment is completed securely '
          'on ${_isGhana ? 'Paystack' : 'Stripe'}, outside Marketlift. '
          'You are not charged by this button.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialog, false),
            child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(dialog, true),
            child: const Text('Continue')),
        ],
      ),
    );
    if (accepted != true || !mounted) return;
    setState(() => _busy = true);
    try {
      _key ??= _newKey();
      final result = await context.read<MarketliftState>().repository.createCheckout(
        listingId: widget.listingId,
        fulfillment: _fulfillment!,
        paymentMethod: _isGhana && _payment == 'pix' ? 'mobile_money' : _payment,
        idempotencyKey: _key!,
        shippingAddress: _fulfillment == 'pickup'
            ? const {}
            : {
                ..._address.map((key, controller) =>
                    MapEntry(key, controller.text.trim())),
                'country': _isGhana ? 'GH' : 'BR',
              },
      );
      final payment = objectOf(result['payment']);
      final checkoutUrl = textOf(objectOf(payment['checkoutData'])['checkout_url']);
      final uri = Uri.tryParse(checkoutUrl);
      final trustedHost = _isGhana
          ? uri?.host == 'checkout.paystack.com'
          : uri?.host == 'checkout.stripe.com' ||
              (uri?.host.endsWith('.stripe.com') ?? false);
      if (uri == null || uri.scheme != 'https' || !trustedHost ||
          uri.userInfo.isNotEmpty || uri.port != 443) {
        throw MarketliftFailure('A secure payment link was not returned. '
          'Check your order history; do not submit another payment.');
      }
      final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!opened) {
        throw MarketliftFailure('Could not open secure checkout. '
          'Check your order history before trying again.');
      }
      if (mounted) context.go('/orders');
    } catch (error) {
      if (mounted) showError(context, error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<MarketliftState>();
    return Scaffold(
      appBar: AppBar(title: Text(state.t('Pagamento seguro', 'Secure checkout'))),
      body: !state.signedIn
          ? Center(child: FilledButton(
              onPressed: () => context.push('/sign-in'),
              child: Text(state.t('Entrar para comprar', 'Sign in to buy'))))
          : FutureBuilder<Map<String, dynamic>>(
              future: _commerce,
              builder: (context, snapshot) {
                if (snapshot.hasError) {
                  return Center(child: TextButton(
                    onPressed: () => setState(() => _commerce =
                        state.repository.listingCommerce(widget.listingId)),
                    child: const Text('Checkout unavailable — Retry')));
                }
                if (!snapshot.hasData) {
                  return const Center(child: CircularProgressIndicator.adaptive());
                }
                final data = snapshot.data!;
                final isGhana = textOf(data['currency']).toUpperCase() == 'GHS' ||
                    textOf(data['countryCode']).toUpperCase() == 'GH';
                _isGhana = isGhana;
                final selectedPayment = isGhana && _payment == 'pix'
                    ? 'mobile_money'
                    : (!isGhana && _payment == 'mobile_money' ? 'pix' : _payment);
                if (data['checkoutEnabled'] != true) {
                  return emptyState(context, Icons.shopping_bag_outlined,
                    state.t('Compra online indisponível', 'Online checkout unavailable'),
                    state.t('Negocie com o vendedor pelo chat.',
                      'Contact the seller to arrange the transaction.'));
                }
                final methods = (data['fulfillmentMethods'] as List<dynamic>? ?? [])
                    .map((item) => item.toString()).toList();
                return Center(child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 570),
                  child: ListView(padding: const EdgeInsets.all(18), children: [
                    SectionHeading(state.t('Entrega', 'Fulfillment')),
                    ...methods.map((method) => RadioListTile<String>(
                      title: Text(switch (method) {
                        'pickup' => state.t('Retirada', 'Pickup'),
                        'shipping' => state.t('Envio', 'Shipping'),
                        'local_delivery' => state.t('Entrega local', 'Local delivery'),
                        _ => method,
                      }),
                      value: method,
                      groupValue: _fulfillment,
                      onChanged: (value) {
                        if (value != null) _chooseFulfillment(value);
                      },
                    )),
                    if (_fulfillment != null && _fulfillment != 'pickup') ...[
                      const SizedBox(height: 12),
                      SectionHeading(state.t('Endereço de entrega', 'Delivery address')),
                      Form(key: _form, child: Column(children: [
                        for (final item in _address.entries) Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: TextFormField(
                            controller: item.value,
                            textCapitalization: TextCapitalization.words,
                            decoration: InputDecoration(labelText: switch (item.key) {
                              'street' => 'Rua / Street',
                              'number' => isGhana ? 'House number (optional)' : 'Número / Number',
                              'district' => 'Bairro / District',
                              'city' => 'Cidade / City',
                              'state' => isGhana ? 'Region' : 'Estado / UF',
                              'zipCode' => isGhana ? 'Postal code (optional)' : 'CEP',
                              _ => item.key,
                            }),
                            onChanged: (_) => _key = null,
                            validator: (raw) {
                              final v = (raw ?? '').trim();
                              if (isGhana && (item.key == 'zipCode' || item.key == 'number')) return null;
                              if (v.isEmpty) return 'Required';
                              if (!isGhana && item.key == 'state' && v.length != 2) {
                                return 'Use a two-letter state code';
                              }
                              if (!isGhana && item.key == 'zipCode' &&
                                v.replaceAll(RegExp(r'\D'), '').length != 8) {
                                return 'Enter an eight-digit CEP';
                              }
                              return null;
                            },
                          ),
                        ),
                      ])),
                    ],
                    if (_quote != null) FutureBuilder<Map<String, dynamic>>(
                      future: _quote,
                      builder: (context, quote) {
                        if (quote.hasError) {
                          return Text('Could not calculate total: ${quote.error}',
                            style: TextStyle(color: Theme.of(context).colorScheme.error));
                        }
                        if (!quote.hasData) return const LinearProgressIndicator();
                        return Card(child: ListTile(
                          title: Text(state.t('Total estimado', 'Estimated total')),
                          subtitle: Text(textOf(quote.data!['currency'])),
                          trailing: Text(money(numberOf(quote.data!['totalCents']) / 100)),
                        ));
                      },
                    ),
                    const SizedBox(height: 15),
                    SectionHeading(state.t('Forma de pagamento', 'Payment method')),
                    SegmentedButton<String>(
                      selected: {selectedPayment},
                      segments: isGhana
                          ? const [
                              ButtonSegment(value: 'mobile_money', label: Text('Mobile Money')),
                              ButtonSegment(value: 'card', label: Text('Card')),
                            ]
                          : const [
                              ButtonSegment(value: 'pix', label: Text('Pix')),
                              ButtonSegment(value: 'card', label: Text('Card')),
                            ],
                      onSelectionChanged: (values) => setState(() {
                        _payment = values.first;
                        _key = null;
                      }),
                    ),
                    const SizedBox(height: 20),
                    FilledButton.icon(
                      onPressed: _busy || _fulfillment == null ? null : _placeOrder,
                      icon: const Icon(Icons.lock_outline),
                      label: Text(_busy ? 'Creating order...' :
                        isGhana ? 'Continue to Paystack' : state.t('Continuar ao Stripe', 'Continue to Stripe')),
                    ),
                    const SizedBox(height: 10),
                    const Text('Payment is only confirmed after the server '
                      'verifies the payment provider response. Check Orders for status. '
                      'Never send card details over marketplace chat.'),
                  ]),
                ));
              },
            ),
    );
  }
}
