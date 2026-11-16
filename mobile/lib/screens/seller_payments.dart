import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';

class SellerPaymentsScreen extends StatefulWidget {
  const SellerPaymentsScreen({super.key});
  @override
  State<SellerPaymentsScreen> createState() => _SellerPaymentsScreenState();
}

class _SellerPaymentsScreenState extends State<SellerPaymentsScreen>
    with WidgetsBindingObserver {
  Future<Map<String, dynamic>>? future;
  bool busy = false;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  void refresh() {
    if (mounted)
      setState(
        () => future = context
            .read<MarketliftState>()
            .repository
            .sellerPayments(),
      );
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) refresh();
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    future ??= app.repository.sellerPayments();
    return Scaffold(
      appBar: AppBar(
        title: Text(app.t('Pagamentos da loja', 'Store payments')),
        actions: [
          IconButton(
            onPressed: refresh,
            tooltip: app.t('Atualizar', 'Refresh'),
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: AsyncPanel<Map<String, dynamic>>(
        future: future!,
        builder: (context, data) {
          final wallet = objectOf(data['mySellerWallet']);
          final account = objectOf(data['mySellerPaymentAccount']);
          final options = objectOf(data['mySellerPayoutSetupOptions']);
          final currency = textOf(wallet['currency'], 'BRL');
          return ListView(
            padding: const EdgeInsets.all(18),
            children: [
              Text(
                textOf(
                  account['setupState'],
                  app.t('Não configurado', 'Not configured'),
                ),
                style: Theme.of(context).textTheme.titleLarge,
              ),
              Text(textOf(account['payoutDestinationMasked'])),
              for (final entry in {
                'pendingCents': app.t('Pendente', 'Pending'),
                'availableCents': app.t('Disponível', 'Available'),
                'payoutRequestedCents': app.t('Em processamento', 'Processing'),
                'paidOutCents': app.t('Pago', 'Paid out'),
              }.entries)
                ListTile(
                  title: Text(entry.value),
                  trailing: Text(
                    money(
                      numberOf(wallet[entry.key]) / 100,
                      currency: currency,
                    ),
                  ),
                ),
              TextButton(
                onPressed: () => context.push('/payment-verification'),
                child: Text(
                  app.t('Verificação de identidade', 'Identity verification'),
                ),
              ),
              if (options['provider'] == 'stripe')
                FilledButton(
                  onPressed: busy
                      ? null
                      : () async {
                          setState(() => busy = true);
                          try {
                            final result = await app.repository
                                .activatePayments();
                            final uri = Uri.tryParse(textOf(result['kycUrl']));
                            if (uri == null ||
                                uri.scheme != 'https' ||
                                uri.host != 'connect.stripe.com' ||
                                uri.userInfo.isNotEmpty)
                              throw Exception(
                                'Onboarding link unavailable. Refresh account status.',
                              );
                            if (!await launchUrl(
                              uri,
                              mode: LaunchMode.externalApplication,
                            ))
                              throw Exception('Could not open onboarding');
                            refresh();
                          } catch (e) {
                            if (context.mounted) showError(context, e);
                          } finally {
                            if (mounted) setState(() => busy = false);
                          }
                        },
                  child: Text(
                    app.t('Configurar recebimentos', 'Set up payouts'),
                  ),
                ),
              if (account['payoutsEnabled'] == true &&
                  numberOf(wallet['availableCents']) > 0)
                OutlinedButton(
                  onPressed: busy
                      ? null
                      : () async {
                          final yes = await showDialog<bool>(
                            context: context,
                            builder: (c) => AlertDialog(
                              title: Text(
                                app.t('Solicitar saque?', 'Request payout?'),
                              ),
                              content: Text(
                                money(
                                  numberOf(wallet['availableCents']) / 100,
                                  currency: currency,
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
                          if (yes != true || !mounted) return;
                          setState(() => busy = true);
                          try {
                            await app.repository.withdrawBalance();
                            refresh();
                          } catch (e) {
                            if (context.mounted) showError(context, e);
                          } finally {
                            if (mounted) setState(() => busy = false);
                          }
                        },
                  child: Text(app.t('Solicitar saque', 'Request payout')),
                ),
            ],
          );
        },
      ),
    );
  }
}
