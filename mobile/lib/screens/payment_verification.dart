import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';

class PaymentVerificationScreen extends StatefulWidget {
  const PaymentVerificationScreen({super.key});
  @override
  State<PaymentVerificationScreen> createState() =>
      _PaymentVerificationScreenState();
}

class _PaymentVerificationScreenState extends State<PaymentVerificationScreen>
    with WidgetsBindingObserver {
  Future<Map<String, dynamic>>? future;
  bool busy = false;
  bool consent = false;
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
            .verificationOverview(),
      );
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) refresh();
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    future ??= app.repository.verificationOverview();
    return Scaffold(
      appBar: AppBar(
        title: Text(
          app.t('Verificação para pagamentos', 'Payment identity verification'),
        ),
        actions: [
          IconButton(
            tooltip: app.t('Atualizar', 'Refresh'),
            onPressed: refresh,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: AsyncPanel<Map<String, dynamic>>(
        future: future!,
        builder: (context, overview) {
          final verification = objectOf(overview['tier2']);
          return ListView(
            padding: const EdgeInsets.all(20),
            children: [
              Text(
                overview['paymentIdentityVerified'] == true
                    ? app.t('Identidade verificada', 'Identity verified')
                    : textOf(
                        verification['status'],
                        app.t('Não iniciada', 'Not started'),
                      ),
                style: Theme.of(context).textTheme.titleLarge,
              ),
              Text(textOf(verification['decisionNote'])),
              Text(
                app.t(
                  'A verificação de documentos e identidade será realizada em uma página segura do provedor. Ao voltar ao aplicativo, atualize para consultar o resultado.',
                  'Document and identity checks take place on the provider’s secure page. Return here and refresh to check the result.',
                ),
              ),
              CheckboxListTile(
                value: consent,
                onChanged: busy
                    ? null
                    : (v) => setState(() => consent = v ?? false),
                title: Text(
                  app.t(
                    'Autorizo o envio dos meus dados para verificação de identidade.',
                    'I consent to sharing my details for identity verification.',
                  ),
                ),
              ),
              FilledButton(
                onPressed:
                    busy ||
                        !consent ||
                        overview['paymentsAvailable'] != true ||
                        overview['paymentIdentityVerified'] == true
                    ? null
                    : () async {
                        setState(() => busy = true);
                        try {
                          final result = await app.repository
                              .startPaymentVerification();
                          final uri = Uri.tryParse(
                            textOf(result['verificationUrl']),
                          );
                          if (uri == null ||
                              uri.scheme != 'https' ||
                              uri.host.isEmpty ||
                              uri.userInfo.isNotEmpty)
                            throw Exception(
                              'Verification link unavailable. Refresh to check status.',
                            );
                          if (!await launchUrl(
                            uri,
                            mode: LaunchMode.externalApplication,
                          ))
                            throw Exception(
                              'Could not open verification. Try again.',
                            );
                          refresh();
                        } catch (e) {
                          if (context.mounted) showError(context, e);
                        } finally {
                          if (mounted) setState(() => busy = false);
                        }
                      },
                child: Text(
                  app.t('Continuar verificação', 'Continue verification'),
                ),
              ),
              if (overview['paymentsAvailable'] != true)
                Text(
                  app.t(
                    'A verificação de pagamentos não está disponível para esta conta.',
                    'Payment verification is unavailable for this account.',
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}
