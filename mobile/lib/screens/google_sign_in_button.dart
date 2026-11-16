import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import 'account_management.dart';

class GoogleSignInButton extends StatefulWidget {
  const GoogleSignInButton({this.disabled = false, super.key});
  final bool disabled;
  @override
  State<GoogleSignInButton> createState() => _GoogleSignInButtonState();
}

class _GoogleSignInButtonState extends State<GoogleSignInButton> {
  Future<Map<String, dynamic>>? _status;
  bool _busy = false;

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    _status ??= app.nativeGoogle.status();
    return FutureBuilder<Map<String, dynamic>>(
      future: _status,
      builder: (context, snapshot) {
        if (snapshot.data?['enabled'] != true) return const SizedBox.shrink();
        return Padding(
          padding: const EdgeInsets.only(top: 12),
          child: SizedBox(
            width: double.infinity,
            child: OutlinedButton(
              onPressed: _busy || widget.disabled || app.authenticating
                  ? null
                  : () async {
                      setState(() => _busy = true);
                      try {
                        final consent = await showDialog<bool>(
                          context: context,
                          builder: (dialog) => AlertDialog(
                            title: Text(
                              app.t(
                                'Continuar com Google',
                                'Continue with Google',
                              ),
                            ),
                            content: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  app.t(
                                    'Ao continuar, você aceita os Termos de Uso e a Política de Privacidade do Marketlift.',
                                    'By continuing, you accept Marketlift’s Terms of Use and Privacy Policy.',
                                  ),
                                ),
                                Wrap(
                                  children: [
                                    TextButton(
                                      onPressed: () =>
                                          openPolicy(context, 'terms'),
                                      child: Text(app.t('Termos', 'Terms')),
                                    ),
                                    TextButton(
                                      onPressed: () =>
                                          openPolicy(context, 'privacy'),
                                      child: Text(
                                        app.t('Privacidade', 'Privacy'),
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                            actions: [
                              TextButton(
                                onPressed: () => Navigator.pop(dialog, false),
                                child: Text(app.t('Cancelar', 'Cancel')),
                              ),
                              FilledButton(
                                onPressed: () => Navigator.pop(dialog, true),
                                child: Text(app.t('Continuar', 'Continue')),
                              ),
                            ],
                          ),
                        );
                        if (consent != true || !mounted) return;
                        final result = await app.signInWithGoogle();
                        if (!context.mounted || result.canceled) return;
                        if (result.verificationId != null) {
                          context.push(
                            '/verify/${Uri.encodeComponent(result.verificationId!)}',
                          );
                        } else {
                          final target = Uri.tryParse(
                            GoRouterState.of(
                                  context,
                                ).uri.queryParameters['returnTo'] ??
                                '',
                          );
                          if (target != null &&
                              !target.hasScheme &&
                              !target.hasAuthority &&
                              target.path.startsWith('/') &&
                              !target.path.startsWith('//'))
                            context.go(target.toString());
                          else
                            context.go('/account');
                        }
                      } catch (error) {
                        if (context.mounted) showError(context, error);
                      } finally {
                        if (mounted) setState(() => _busy = false);
                      }
                    },
              child: Text(
                _busy
                    ? app.t('Aguarde…', 'Please wait…')
                    : app.t('Continuar com Google', 'Continue with Google'),
              ),
            ),
          ),
        );
      },
    );
  }
}
