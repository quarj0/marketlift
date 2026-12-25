import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';

class OnlineSalesScreen extends StatefulWidget {
  const OnlineSalesScreen({required this.id, super.key});
  final String id;
  @override
  State<OnlineSalesScreen> createState() => _OnlineSalesScreenState();
}

class _OnlineSalesScreenState extends State<OnlineSalesScreen> {
  Future<Map<String, dynamic>>? future;
  final form = GlobalKey<FormState>();
  final stock = TextEditingController();
  final package = {
    for (final key in [
      'packageWeightGrams',
      'packageLengthCm',
      'packageWidthCm',
      'packageHeightCm',
    ])
      key: TextEditingController(),
  };
  final options = <String, bool>{};
  bool loaded = false;
  bool busy = false;
  @override
  void dispose() {
    stock.dispose();
    for (final c in package.values) {
      c.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    future ??= app.repository.listingCommerce(widget.id);
    return Scaffold(
      appBar: AppBar(title: Text(app.t('Venda online', 'Online sales'))),
      body: AsyncPanel<Map<String, dynamic>>(
        future: future!,
        builder: (context, data) {
          if (!loaded) {
            loaded = true;
            stock.text = textOf(data['stockQuantity'], '1');
            final methods = data['fulfillmentMethods'] as List<dynamic>? ?? [];
            options.addAll({
              'checkoutEnabled': data['sellerCheckoutEnabled'] == true,
              'shippingEnabled': methods.contains('shipping'),
              'localDeliveryEnabled': methods.contains('local_delivery'),
              'pickupEnabled': methods.contains('pickup'),
            });
            for (final entry in package.entries) {
              entry.value.text = textOf(data[entry.key]);
            }
          }
          return Form(
            key: form,
            child: ListView(
              padding: const EdgeInsets.all(18),
              children: [
                for (final entry in {
                  'checkoutEnabled': app.t(
                    'Aceitar pagamento online',
                    'Accept online payment',
                  ),
                  'pickupEnabled': app.t('Retirada', 'Pickup'),
                  'shippingEnabled': app.t('Envio', 'Shipping'),
                  'localDeliveryEnabled': app.t(
                    'Entrega local',
                    'Local delivery',
                  ),
                }.entries)
                  SwitchListTile(
                    title: Text(entry.value),
                    value: options[entry.key] ?? false,
                    onChanged: busy
                        ? null
                        : (v) => setState(() => options[entry.key] = v),
                  ),
                TextFormField(
                  controller: stock,
                  enabled: !busy,
                  keyboardType: TextInputType.number,
                  decoration: InputDecoration(
                    labelText: app.t('Quantidade em estoque', 'Stock quantity'),
                  ),
                  validator: (v) =>
                      int.tryParse(v ?? '') == null || int.parse(v!) < 0
                      ? 'Quantidade inválida / Invalid quantity'
                      : null,
                ),
                if (options['shippingEnabled'] == true) ...[
                  const SizedBox(height: 16),
                  Text(
                    app.t(
                      'Embalagem para cálculo do frete',
                      'Package for shipping calculation',
                    ),
                  ),
                  for (final entry in package.entries)
                    Padding(
                      padding: const EdgeInsets.only(top: 10),
                      child: TextFormField(
                        controller: entry.value,
                        enabled: !busy,
                        keyboardType: TextInputType.number,
                        decoration: InputDecoration(
                          labelText: const {
                            'packageWeightGrams': 'Peso (g) / Weight',
                            'packageLengthCm': 'Comprimento (cm) / Length',
                            'packageWidthCm': 'Largura (cm) / Width',
                            'packageHeightCm': 'Altura (cm) / Height',
                          }[entry.key],
                        ),
                        validator: (v) => (int.tryParse(v ?? '') ?? 0) <= 0
                            ? 'Informe um valor positivo / Enter a positive value'
                            : null,
                      ),
                    ),
                ],
                const SizedBox(height: 20),
                FilledButton(
                  onPressed: busy
                      ? null
                      : () async {
                          if (!form.currentState!.validate()) return;
                          if (options['checkoutEnabled'] == true &&
                              ![
                                'shippingEnabled',
                                'pickupEnabled',
                                'localDeliveryEnabled',
                              ].any((key) => options[key] == true)) {
                            showError(
                              context,
                              app.t(
                                'Escolha uma forma de entrega',
                                'Choose a fulfillment method',
                              ),
                            );
                            return;
                          }
                          setState(() => busy = true);
                          try {
                            await app.repository.configureCommerce({
                              'listingId': widget.id,
                              ...options,
                              'stockQuantity': int.parse(stock.text),
                              if (options['shippingEnabled'] == true)
                                for (final entry in package.entries)
                                  entry.key: int.parse(entry.value.text),
                            });
                            if (context.mounted) Navigator.pop(context);
                          } catch (e) {
                            if (context.mounted) showError(context, e);
                          } finally {
                            if (mounted) setState(() => busy = false);
                          }
                        },
                  child: Text(app.t('Salvar', 'Save')),
                ),
                const SizedBox(height: 16),
                Text(
                  app.t(
                    'A disponibilidade final depende das regras da categoria e da verificação da sua conta.',
                    'Final availability depends on category rules and your account verification.',
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}
