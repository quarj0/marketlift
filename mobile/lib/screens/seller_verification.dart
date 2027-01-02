import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';

/// CPF check digits (client-side typo check; backend/provider is authoritative).
bool validBrazilCpf(String input) {
  final digits = input.replaceAll(RegExp(r'\D'), '');
  if (digits.length != 11 || RegExp(r'^(\d)\1{10}$').hasMatch(digits)) {
    return false;
  }
  for (var length = 9; length <= 10; length++) {
    var sum = 0;
    for (var i = 0; i < length; i++) {
      sum += int.parse(digits[i]) * (length + 1 - i);
    }
    final check = (sum * 10) % 11;
    if (int.parse(digits[length]) != (check == 10 ? 0 : check)) return false;
  }
  return true;
}

class SellerVerificationScreen extends StatefulWidget {
  const SellerVerificationScreen({super.key});

  @override
  State<SellerVerificationScreen> createState() =>
      _SellerVerificationScreenState();
}

class _SellerVerificationScreenState extends State<SellerVerificationScreen> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _cpf = TextEditingController();
  DateTime? _birthday;
  Future<Map<String, dynamic>?>? _submission;
  bool _submitting = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _submission ??= context
        .read<MarketliftState>()
        .repository
        .sellerVerification();
  }

  @override
  void dispose() {
    _name.dispose();
    _cpf.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    if (_birthday == null) {
      showError(context, 'Select your date of birth.');
      return;
    }
    final birthday = _birthday!;
    final value =
        '${birthday.year.toString().padLeft(4, '0')}-'
        '${birthday.month.toString().padLeft(2, '0')}-'
        '${birthday.day.toString().padLeft(2, '0')}';
    final agree = await confirmDialog(
      context,
      title: 'Submit verification details?',
      message:
          'Your CPF, legal name and date of birth will be sent to the '
          'Marketlift verification service. Only submit your own information.',
      confirm: 'Submit',
    );
    if (!agree || !mounted) return;
    setState(() => _submitting = true);
    try {
      await context.read<MarketliftState>().repository.submitSellerVerification(
        name: _name.text,
        cpf: _cpf.text,
        birthDate: value,
      );
      // Sensitive identity input remains in memory only until submission.
      _cpf.clear();
      if (mounted) {
        setState(
          () => _submission = context
              .read<MarketliftState>()
              .repository
              .sellerVerification(),
        );
        showNotice(context, 'Verification submitted for review.');
      }
    } catch (error) {
      if (mounted) showError(context, error);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return Scaffold(
      appBar: AppBar(
        title: Text(app.t('Verificação do vendedor', 'Seller verification')),
      ),
      body: !app.signedIn || app.account?.sellerId == null
          ? emptyState(
              context,
              Icons.verified_user_outlined,
              app.t('Conta de vendedor necessária', 'Seller account required'),
              app.t(
                'Ative as vendas antes de verificar sua identidade.',
                'Activate selling before verifying your identity.',
              ),
              action: FilledButton(
                onPressed: () => context.go('/sell'),
                child: Text(
                  app.t('Ative uma conta de vendedor', 'Activate selling first'),
                ),
              ),
            )
          : FutureBuilder<Map<String, dynamic>?>(
              future: _submission,
              builder: (context, snapshot) {
                if (snapshot.hasError) {
                  return emptyState(
                    context,
                    Icons.cloud_off_rounded,
                    'Could not load verification',
                    snapshot.error.toString(),
                    action: OutlinedButton(
                      onPressed: () => setState(
                        () => _submission = app.repository.sellerVerification(),
                      ),
                      child: const Text('Retry'),
                    ),
                  );
                }
                if (!snapshot.hasData &&
                    snapshot.connectionState != ConnectionState.done) {
                  return const Center(
                    child: CircularProgressIndicator.adaptive(),
                  );
                }
                final current = snapshot.data;
                final status = textOf(current?['status']);
                final active = ['pending', 'review', 'verified'].contains(status);
                return Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 520),
                    child: ListView(
                      padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
                      children: [
                        Panel(
                          color: context.tint,
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Icon(Icons.verified_user_outlined,
                                  color: context.brand, size: 28),
                              const SizedBox(width: 14),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      app.t('Venda com mais confiança',
                                          'Sell with more trust'),
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w800,
                                        fontSize: 16,
                                      ),
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      app.t(
                                        'Vendedores verificados passam mais segurança aos compradores.',
                                        'Verified sellers earn more trust from buyers.',
                                      ),
                                      style: const TextStyle(
                                        fontSize: 13,
                                        height: 1.45,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 16),
                        if (current != null)
                          Panel(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        app.t('Status', 'Verification status'),
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                    ),
                                    StatusPill(status, tone: toneForStatus(status)),
                                  ],
                                ),
                                if (textOf(current['cpfMasked']).isNotEmpty) ...[
                                  const SizedBox(height: 10),
                                  Text(
                                    'CPF: ${textOf(current['cpfMasked'])}',
                                    style: TextStyle(color: context.muted),
                                  ),
                                ],
                                if (textOf(current['decisionNote']).isNotEmpty) ...[
                                  const SizedBox(height: 6),
                                  Text(textOf(current['decisionNote'])),
                                ],
                              ],
                            ),
                          ),
                        if (active) ...[
                          const SizedBox(height: 14),
                          Text(
                            'Your verification is recorded. Pending and review '
                            'statuses require server-side processing.',
                            style: TextStyle(color: context.muted, height: 1.45),
                          ),
                        ] else ...[
                          const SizedBox(height: 22),
                          SectionHeading(
                            app.t('Seus dados oficiais', 'Your legal details'),
                          ),
                          Form(
                            key: _form,
                            child: Column(
                              children: [
                                TextFormField(
                                  controller: _name,
                                  textCapitalization: TextCapitalization.words,
                                  autofillHints: const [AutofillHints.name],
                                  decoration: const InputDecoration(
                                    labelText: 'Nome legal / Legal name',
                                    prefixIcon: Icon(Icons.badge_outlined),
                                  ),
                                  validator: (v) => (v ?? '').trim().length < 3
                                      ? 'Enter your legal name'
                                      : null,
                                ),
                                const FieldGap(),
                                TextFormField(
                                  controller: _cpf,
                                  keyboardType: TextInputType.number,
                                  autofillHints: const [],
                                  enableSuggestions: false,
                                  autocorrect: false,
                                  decoration: const InputDecoration(
                                    labelText: 'CPF',
                                    helperText: '11 dígitos / 11 digits',
                                    prefixIcon: Icon(Icons.numbers_rounded),
                                  ),
                                  validator: (v) => validBrazilCpf(v ?? '')
                                      ? null
                                      : 'Enter a valid CPF',
                                ),
                              ],
                            ),
                          ),
                          const FieldGap(),
                          OutlinedButton.icon(
                            icon: const Icon(Icons.calendar_today_outlined),
                            label: Text(
                              _birthday == null
                                  ? app.t('Data de nascimento', 'Date of birth')
                                  : '${_birthday!.day}/${_birthday!.month}/${_birthday!.year}',
                            ),
                            onPressed: () async {
                              final today = DateTime.now();
                              final selected = await showDatePicker(
                                context: context,
                                initialDate:
                                    _birthday ?? DateTime(today.year - 25),
                                firstDate: DateTime(1900),
                                lastDate: DateTime(
                                  today.year,
                                  today.month,
                                  today.day,
                                ).subtract(const Duration(days: 1)),
                              );
                              if (selected != null && mounted) {
                                setState(() => _birthday = selected);
                              }
                            },
                          ),
                          const SizedBox(height: 20),
                          FilledButton(
                            onPressed: _submitting ? null : _submit,
                            child: Text(
                              _submitting
                                  ? app.t('Enviando...', 'Submitting...')
                                  : app.t(
                                      'Enviar para verificação',
                                      'Submit for review',
                                    ),
                            ),
                          ),
                          const SizedBox(height: 14),
                          Text(
                            app.t(
                              'Se a verificação estiver indisponível, o servidor irá '
                                  'informar. Os dados não são salvos neste dispositivo.',
                              'If identity verification is disabled, the server will '
                                  'reject submission. Identity details are not stored on device.',
                            ),
                            style: TextStyle(
                              color: context.muted,
                              fontSize: 12.5,
                              height: 1.45,
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                );
              },
            ),
    );
  }
}
