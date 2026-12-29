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
    final agree = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const Text('Submit verification details?'),
        content: const Text(
          'Your identity number, legal name and date of birth will be sent to the '
          'Marketlift verification service. Only submit your own information.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialog, true),
            child: const Text('Submit'),
          ),
        ],
      ),
    );
    if (agree != true || !mounted) return;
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
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Verification submitted for review.')),
        );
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
          ? Center(
              child: FilledButton(
                onPressed: () => context.go('/sell'),
                child: Text(
                  app.t(
                    'Ative uma conta de vendedor',
                    'Activate selling first',
                  ),
                ),
              ),
            )
          : FutureBuilder<Map<String, dynamic>?>(
              future: _submission,
              builder: (context, snapshot) {
                if (snapshot.hasError) {
                  return Center(
                    child: TextButton(
                      onPressed: () => setState(
                        () => _submission = app.repository.sellerVerification(),
                      ),
                      child: const Text('Could not load verification — Retry'),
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
                final active = [
                  'pending',
                  'review',
                  'verified',
                ].contains(status);
                return Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 520),
                    child: ListView(
                      padding: const EdgeInsets.all(20),
                      children: [
                        const Icon(
                          Icons.verified_user_outlined,
                          color: electric,
                          size: 52,
                        ),
                        const SizedBox(height: 14),
                        if (current != null)
                          Card(
                            child: Padding(
                              padding: const EdgeInsets.all(16),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'Verification status: $status',
                                    style: Theme.of(
                                      context,
                                    ).textTheme.titleMedium,
                                  ),
                                  if (textOf(current['cpfMasked']).isNotEmpty)
                                    Text(
                                      'CPF: ${textOf(current['cpfMasked'])}',
                                    ),
                                  if (textOf(
                                    current['decisionNote'],
                                  ).isNotEmpty)
                                    Text(textOf(current['decisionNote'])),
                                ],
                              ),
                            ),
                          ),
                        if (active)
                          const Text(
                            'Your verification is recorded. '
                            'Pending and review statuses require server-side processing.',
                          )
                        else ...[
                          Text(
                            app.t(
                              'Informe seus dados oficiais.',
                              'Enter your legal identity details.',
                            ),
                          ),
                          const SizedBox(height: 10),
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
                                  ),
                                  validator: (v) => (v ?? '').trim().length < 3
                                      ? 'Enter your legal name'
                                      : null,
                                ),
                                const SizedBox(height: 12),
                                TextFormField(
                                  controller: _cpf,
                                  keyboardType: app.countryCode == 'BR'
                                      ? TextInputType.number
                                      : TextInputType.text,
                                  autofillHints: const [],
                                  enableSuggestions: false,
                                  autocorrect: false,
                                  decoration: InputDecoration(
                                    labelText: textOf(
                                      app.market['identityLabel'],
                                      'CPF',
                                    ),
                                    helperText: app.countryCode == 'BR'
                                        ? '11 dígitos / 11 digits'
                                        : null,
                                  ),
                                  validator: (v) => app.countryCode != 'BR'
                                      ? ((v ?? '').trim().isEmpty
                                            ? 'Required'
                                            : null)
                                      : validBrazilCpf(v ?? '')
                                      ? null
                                      : 'Enter a valid CPF',
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 15),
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
                          const SizedBox(height: 18),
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
                          const SizedBox(height: 12),
                          Text(
                            app.t(
                              'Se a verificação estiver indisponível, o servidor irá '
                                  'informar. Os dados não são salvos neste dispositivo.',
                              'If identity verification is disabled, the server will '
                                  'reject submission. Identity details are not stored on device.',
                            ),
                            style: Theme.of(context).textTheme.bodySmall,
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
