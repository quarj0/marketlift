import 'dart:math';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/marketlift_api.dart';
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
    for (final key in ['street', 'number', 'district', 'city', 'state', 'zipCode'])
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
    final accepted = await confirmDialog(
      context,
      title: 'Continue to secure payment?',
      message:
          'The order will be created with your selected fulfillment and payment '
          'method. Card/Pix payment is completed on Stripe, outside Marketlift. '
          'You are not charged by this button.',
      confirm: 'Continue',
    );
    if (!accepted || !mounted) return;
    setState(() => _busy = true);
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
                : _address.map(
                    (key, controller) => MapEntry(key, controller.text.trim()),
                  ),
          );
      final payment = objectOf(result['payment']);
      final checkoutUrl = textOf(
        objectOf(payment['checkoutData'])['checkout_url'],
      );
      final uri = Uri.tryParse(checkoutUrl);
      if (uri == null ||
          uri.scheme != 'https' ||
          !(uri.host == 'checkout.stripe.com' ||
              uri.host.endsWith('.stripe.com'))) {
        throw MarketliftFailure(
          'A secure Stripe payment link was not returned. '
          'Check your order history; do not submit another payment.',
        );
      }
      final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!opened) {
        throw MarketliftFailure(
          'Could not open Stripe checkout. '
          'Check your order history before trying again.',
        );
      }
      if (mounted) context.go('/orders');
    } catch (error) {
      if (mounted) showError(context, error);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  (IconData, String, String) _method(MarketliftState state, String method) =>
      switch (method) {
        'pickup' => (
          Icons.store_mall_directory_outlined,
          state.t('Retirada', 'Pickup'),
          state.t('Combine a retirada com o vendedor', 'Collect from the seller'),
        ),
        'shipping' => (
          Icons.local_shipping_outlined,
          state.t('Envio', 'Shipping'),
          state.t('Entregue no seu endereço', 'Delivered to your address'),
        ),
        'local_delivery' => (
          Icons.two_wheeler_outlined,
          state.t('Entrega local', 'Local delivery'),
          state.t('Entrega por entregador local', 'Delivered by a local rider'),
        ),
        _ => (Icons.inventory_2_outlined, method, ''),
      };

  Widget _choice({
    required bool selected,
    required VoidCallback onTap,
    required IconData icon,
    required String title,
    String subtitle = '',
  }) => Padding(
    padding: const EdgeInsets.only(bottom: 10),
    child: Material(
      color: selected ? context.tint : context.colors.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(
          color: selected ? context.brand : context.line,
          width: selected ? 1.6 : 1,
        ),
      ),
      child: InkWell(
        customBorder: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
        ),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            children: [
              IconBadge(icon, size: 40),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 15,
                      ),
                    ),
                    if (subtitle.isNotEmpty)
                      Text(
                        subtitle,
                        style: TextStyle(color: context.muted, fontSize: 12.5),
                      ),
                  ],
                ),
              ),
              Icon(
                selected
                    ? Icons.radio_button_checked_rounded
                    : Icons.radio_button_unchecked_rounded,
                color: selected ? context.brand : context.muted,
              ),
            ],
          ),
        ),
      ),
    ),
  );

  @override
  Widget build(BuildContext context) {
    final state = context.watch<MarketliftState>();
    return Scaffold(
      appBar: AppBar(
        title: Text(state.t('Pagamento seguro', 'Secure checkout')),
      ),
      body: !state.signedIn
          ? SignInPrompt(
              icon: Icons.shopping_bag_outlined,
              title: state.t('Entrar para comprar', 'Sign in to buy'),
              description: state.t(
                'Você precisa de uma conta para finalizar a compra.',
                'You need an account to complete a purchase.',
              ),
            )
          : FutureBuilder<Map<String, dynamic>>(
              future: _commerce,
              builder: (context, snapshot) {
                if (snapshot.hasError) {
                  return emptyState(
                    context,
                    Icons.cloud_off_rounded,
                    'Checkout unavailable',
                    snapshot.error.toString(),
                    action: OutlinedButton(
                      onPressed: () => setState(
                        () => _commerce = state.repository.listingCommerce(
                          widget.listingId,
                        ),
                      ),
                      child: const Text('Retry'),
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
                final methods =
                    (data['fulfillmentMethods'] as List<dynamic>? ?? [])
                        .map((item) => item.toString())
                        .toList();
                return Column(
                  children: [
                    Expanded(
                      child: Center(
                        child: ConstrainedBox(
                          constraints: const BoxConstraints(maxWidth: 570),
                          child: ListView(
                            padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
                            children: [
                              SectionHeading(state.t('Entrega', 'Fulfillment')),
                              for (final method in methods)
                                Builder(
                                  builder: (_) {
                                    final (icon, title, sub) = _method(
                                      state,
                                      method,
                                    );
                                    return _choice(
                                      selected: _fulfillment == method,
                                      onTap: () => _chooseFulfillment(method),
                                      icon: icon,
                                      title: title,
                                      subtitle: sub,
                                    );
                                  },
                                ),
                              if (_fulfillment != null &&
                                  _fulfillment != 'pickup') ...[
                                const SizedBox(height: 14),
                                SectionHeading(
                                  state.t('Endereço de entrega', 'Delivery address'),
                                ),
                                Form(
                                  key: _form,
                                  child: Column(
                                    children: [
                                      for (final item in _address.entries)
                                        Padding(
                                          padding: const EdgeInsets.only(bottom: 12),
                                          child: TextFormField(
                                            controller: item.value,
                                            textCapitalization:
                                                TextCapitalization.words,
                                            decoration: InputDecoration(
                                              labelText: switch (item.key) {
                                                'street' => 'Rua / Street',
                                                'number' => 'Número / Number',
                                                'district' => 'Bairro / District',
                                                'city' => 'Cidade / City',
                                                'state' => 'Estado / UF',
                                                'zipCode' => 'CEP',
                                                _ => item.key,
                                              },
                                            ),
                                            onChanged: (_) => _key = null,
                                            validator: (raw) {
                                              final v = (raw ?? '').trim();
                                              if (v.isEmpty) return 'Required';
                                              if (item.key == 'state' &&
                                                  v.length != 2) {
                                                return 'Use a two-letter state code';
                                              }
                                              if (item.key == 'zipCode' &&
                                                  v
                                                          .replaceAll(
                                                            RegExp(r'\D'),
                                                            '',
                                                          )
                                                          .length !=
                                                      8) {
                                                return 'Enter an eight-digit CEP';
                                              }
                                              return null;
                                            },
                                          ),
                                        ),
                                    ],
                                  ),
                                ),
                              ],
                              const SizedBox(height: 10),
                              SectionHeading(
                                state.t('Forma de pagamento', 'Payment method'),
                              ),
                              _choice(
                                selected: _payment == 'pix',
                                onTap: () => setState(() {
                                  _payment = 'pix';
                                  _key = null;
                                }),
                                icon: Icons.qr_code_2_rounded,
                                title: 'Pix',
                                subtitle: state.t('Aprovação imediata', 'Instant approval'),
                              ),
                              _choice(
                                selected: _payment == 'card',
                                onTap: () => setState(() {
                                  _payment = 'card';
                                  _key = null;
                                }),
                                icon: Icons.credit_card_rounded,
                                title: state.t('Cartão', 'Card'),
                                subtitle: state.t('Crédito ou débito', 'Credit or debit'),
                              ),
                              if (_quote != null) ...[
                                const SizedBox(height: 10),
                                FutureBuilder<Map<String, dynamic>>(
                                  future: _quote,
                                  builder: (context, quote) {
                                    if (quote.hasError) {
                                      return Text(
                                        'Could not calculate total: ${quote.error}',
                                        style: TextStyle(
                                          color: context.colors.error,
                                        ),
                                      );
                                    }
                                    if (!quote.hasData) {
                                      return const LinearProgressIndicator();
                                    }
                                    return Panel(
                                      child: Row(
                                        children: [
                                          Expanded(
                                            child: Column(
                                              crossAxisAlignment:
                                                  CrossAxisAlignment.start,
                                              children: [
                                                Text(
                                                  state.t(
                                                    'Total estimado',
                                                    'Estimated total',
                                                  ),
                                                  style: TextStyle(
                                                    color: context.muted,
                                                    fontSize: 13,
                                                  ),
                                                ),
                                                Text(
                                                  'BRL · ${textOf(quote.data!['currency'])}',
                                                  style: TextStyle(
                                                    color: context.muted,
                                                    fontSize: 11.5,
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ),
                                          Text(
                                            money(
                                              numberOf(quote.data!['totalCents']) /
                                                  100,
                                            ),
                                            style: TextStyle(
                                              fontSize: 24,
                                              fontWeight: FontWeight.w800,
                                              letterSpacing: -0.6,
                                              color: context.brand,
                                            ),
                                          ),
                                        ],
                                      ),
                                    );
                                  },
                                ),
                              ],
                              const SizedBox(height: 16),
                              Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Icon(
                                    Icons.lock_outline_rounded,
                                    size: 16,
                                    color: context.muted,
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      'Payment is only confirmed when the server receives '
                                      'the Stripe webhook. Check Orders for status. Never '
                                      'send card details over marketplace chat.',
                                      style: TextStyle(
                                        color: context.muted,
                                        fontSize: 12.5,
                                        height: 1.45,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                    BottomActionBar(
                      child: FilledButton.icon(
                        onPressed: _busy || _fulfillment == null
                            ? null
                            : _placeOrder,
                        icon: const Icon(Icons.lock_outline),
                        label: Text(
                          _busy
                              ? 'Creating order...'
                              : state.t('Continuar ao Stripe', 'Continue to Stripe'),
                        ),
                      ),
                    ),
                  ],
                );
              },
            ),
    );
  }
}
