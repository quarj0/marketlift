import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import 'account_management.dart';

class RecoverAccountScreen extends StatefulWidget {
  const RecoverAccountScreen({super.key});

  @override
  State<RecoverAccountScreen> createState() => _RecoverAccountScreenState();
}

class _RecoverAccountScreenState extends State<RecoverAccountScreen> {
  final email = TextEditingController();
  final code = TextEditingController();
  bool busy = false;
  bool sent = false;
  bool done = false;

  @override
  void dispose() {
    email.dispose();
    code.dispose();
    super.dispose();
  }

  Future<void> requestCode() async {
    if (busy || !email.text.contains('@')) return;
    setState(() => busy = true);
    try {
      await context.read<MarketliftState>().repository.requestAccountRecovery(
        email.text,
      );
      if (mounted) setState(() => sent = true);
    } catch (error) {
      if (mounted) showError(context, error);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> confirm() async {
    if (busy || code.text.trim().length != 6) return;
    setState(() => busy = true);
    try {
      await context.read<MarketliftState>().repository.confirmAccountRecovery(
        email.text,
        code.text,
      );
      if (mounted) setState(() => done = true);
    } catch (error) {
      if (mounted) showError(context, error);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return Scaffold(
      appBar: AppBar(
        title: Text(app.t('Recuperar conta', 'Recover account')),
      ),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Text(
            app.t(
              'Reabra a mesma conta usando o e-mail verificado.',
              'Reopen the same closed account with your verified email.',
            ),
            style: const TextStyle(fontSize: 16, height: 1.4),
          ),
          const SizedBox(height: 18),
          if (done)
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  app.t(
                    'Conta recuperada. Seus dados e histórico foram preservados. Entre com as credenciais que você já usava.',
                    'Account recovered. Your details and history are preserved. Sign in using your existing credentials.',
                  ),
                ),
                const SizedBox(height: 16),
                FilledButton(
                  onPressed: () => context.go('/sign-in'),
                  child: Text(app.t('Entrar', 'Sign in')),
                ),
              ],
            )
          else if (!sent) ...[
            TextField(
              controller: email,
              keyboardType: TextInputType.emailAddress,
              autofillHints: const [AutofillHints.email],
              decoration: InputDecoration(
                labelText: app.t('E-mail da conta', 'Account email'),
              ),
            ),
            const SizedBox(height: 12),
            Text(
              app.t(
                'Se a conta estiver elegível, enviaremos um código de uso único. Contas suspensas ou com pedido de apagamento não podem ser recuperadas por aqui.',
                'If eligible, we will send a one-time code. Suspended accounts and accounts with a pending personal-data erasure request cannot use self-service recovery.',
              ),
              style: const TextStyle(color: Colors.blueGrey, height: 1.4),
            ),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: busy ? null : requestCode,
              child: Text(
                app.t('Enviar código de recuperação', 'Send recovery code'),
              ),
            ),
          ] else ...[
            Text(
              app.t(
                'Se esta conta puder ser recuperada, enviamos um código ao endereço informado. Ele expira em 15 minutos.',
                'If the account is eligible, a recovery code has been sent to that email. It expires in 15 minutes.',
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: code,
              keyboardType: TextInputType.number,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              maxLength: 6,
              onChanged: (_) => setState(() {}),
              decoration: InputDecoration(
                labelText: app.t('Código de seis dígitos', 'Six-digit code'),
              ),
            ),
            FilledButton(
              onPressed: busy || code.text.trim().length != 6 ? null : confirm,
              child: Text(app.t('Recuperar minha conta', 'Recover my account')),
            ),
            TextButton(
              onPressed: busy
                  ? null
                  : () => setState(() {
                      sent = false;
                      code.clear();
                    }),
              child: Text(
                app.t(
                  'Usar outro e-mail ou pedir um novo código',
                  'Use another email or request a new code',
                ),
              ),
            ),
          ],
          TextButton(
            onPressed: () => openPolicy(context, 'help/report'),
            child: Text(app.t('Contatar suporte', 'Contact support')),
          ),
        ],
      ),
    );
  }
}
