import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';

/// Shared frame for every signed-out flow: back button, brand, big title.
class _AuthFrame extends StatelessWidget {
  const _AuthFrame({
    required this.title,
    required this.subtitle,
    required this.children,
    this.showBrand = true,
  });
  final String title;
  final String subtitle;
  final List<Widget> children;
  final bool showBrand;
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(),
    body: SafeArea(
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 460),
          child: ListView(
            padding: const EdgeInsets.fromLTRB(24, 4, 24, 32),
            children: [
              if (showBrand) ...[const Brand(), const SizedBox(height: 28)],
              Text(
                title,
                style: const TextStyle(
                  fontSize: 30,
                  fontWeight: FontWeight.w800,
                  letterSpacing: -1,
                  height: 1.1,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                subtitle,
                style: TextStyle(color: context.muted, fontSize: 15, height: 1.5),
              ),
              const SizedBox(height: 28),
              ...children,
            ],
          ),
        ),
      ),
    ),
  );
}

/// "or" divider, Google button and terms disclosure. Hidden until the backend
/// reports that Google sign-in is enabled.
class _GoogleSection extends StatefulWidget {
  const _GoogleSection();
  @override
  State<_GoogleSection> createState() => _GoogleSectionState();
}

class _GoogleSectionState extends State<_GoogleSection> {
  @override
  void initState() {
    super.initState();
    context.read<MarketliftState>().loadGoogleStatus();
  }

  Future<void> start() async {
    try {
      await context.read<MarketliftState>().startGoogle();
    } catch (error) {
      if (mounted) showError(context, error);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    if (!app.googleEnabled) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 22),
      child: Column(
        children: [
          Row(
            children: [
              const Expanded(child: Divider()),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: Text(
                  app.t('ou', 'or'),
                  style: TextStyle(color: context.muted, fontSize: 13),
                ),
              ),
              const Expanded(child: Divider()),
            ],
          ),
          const SizedBox(height: 16),
          OutlinedButton(
            onPressed: app.googleBusy ? null : start,
            child: app.googleBusy
                ? Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(strokeWidth: 2.2),
                      ),
                      const SizedBox(width: 10),
                      Flexible(
                        child: Text(
                          app.t('Aguardando o Google…', 'Waiting for Google…'),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                  )
                : Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Text(
                        'G',
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF4285F4),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Flexible(
                        child: Text(
                          app.t(
                            'Continuar com o Google',
                            'Continue with Google',
                          ),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                  ),
          ),
          if (app.googleBusy)
            TextButton(
              onPressed: app.cancelGoogle,
              child: Text(app.t('Cancelar', 'Cancel')),
            ),
          const SizedBox(height: 8),
          Text(
            app.t(
              'Ao continuar com o Google, você aceita os Termos de Uso e a Política de Privacidade.',
              'By continuing with Google you accept the Terms and Privacy Policy.',
            ),
            textAlign: TextAlign.center,
            style: TextStyle(color: context.muted, fontSize: 12.5, height: 1.4),
          ),
        ],
      ),
    );
  }
}

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final form = GlobalKey<FormState>();
  final email = TextEditingController();
  final password = TextEditingController();
  bool busy = false;
  bool hidden = true;

  @override
  void dispose() {
    email.dispose();
    password.dispose();
    super.dispose();
  }

  Future<void> submit() async {
    if (!form.currentState!.validate() || busy) return;
    setState(() => busy = true);
    try {
      await context.read<MarketliftState>().signIn(email.text, password.text);
      if (mounted) context.pop();
    } catch (error) {
      if (mounted) showError(context, error);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return _AuthFrame(
      title: app.t('Bem-vindo de volta', 'Welcome back'),
      subtitle: app.t(
        'Entre para conversar e salvar anúncios.',
        'Sign in to message sellers and save listings.',
      ),
      children: [
        Form(
          key: form,
          child: Column(
            children: [
              TextFormField(
                controller: email,
                autofillHints: const [
                  AutofillHints.username,
                  AutofillHints.email,
                ],
                keyboardType: TextInputType.emailAddress,
                textInputAction: TextInputAction.next,
                decoration: InputDecoration(
                  labelText: app.t('E-mail ou telefone', 'Email or phone'),
                  prefixIcon: const Icon(Icons.mail_outline_rounded),
                ),
                validator: (value) => value == null || value.trim().isEmpty
                    ? app.t('Informe seu e-mail.', 'Enter your email.')
                    : null,
              ),
              const FieldGap(),
              TextFormField(
                controller: password,
                obscureText: hidden,
                autofillHints: const [AutofillHints.password],
                decoration: InputDecoration(
                  labelText: app.t('Senha', 'Password'),
                  prefixIcon: const Icon(Icons.lock_outline_rounded),
                  suffixIcon: IconButton(
                    tooltip: hidden ? 'Show password' : 'Hide password',
                    icon: Icon(
                      hidden
                          ? Icons.visibility_outlined
                          : Icons.visibility_off_outlined,
                    ),
                    onPressed: () => setState(() => hidden = !hidden),
                  ),
                ),
                validator: (value) => value == null || value.isEmpty
                    ? app.t('Informe sua senha.', 'Enter your password.')
                    : null,
                onFieldSubmitted: (_) => submit(),
              ),
            ],
          ),
        ),
        Align(
          alignment: Alignment.centerRight,
          child: TextButton(
            onPressed: () => context.push('/forgot-password'),
            child: Text(app.t('Esqueci minha senha', 'Forgot password?')),
          ),
        ),
        const SizedBox(height: 8),
        FilledButton(
          onPressed: busy ? null : submit,
          child: busy
              ? const SizedBox(
                  width: 22,
                  height: 22,
                  child: CircularProgressIndicator(strokeWidth: 2.4),
                )
              : Text(app.t('Entrar', 'Sign in')),
        ),
        const _GoogleSection(),
        const SizedBox(height: 22),
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text(
              app.t('Novo por aqui?', 'New to Marketlift?'),
              style: TextStyle(color: context.muted),
            ),
            TextButton(
              onPressed: () => context.push('/register'),
              child: Text(app.t('Criar conta', 'Create account')),
            ),
          ],
        ),
      ],
    );
  }
}

class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key});
  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final form = GlobalKey<FormState>();
  final name = TextEditingController();
  final email = TextEditingController();
  final phone = TextEditingController();
  final password = TextEditingController();
  bool accepted = false;
  bool busy = false;
  bool hidden = true;

  @override
  void dispose() {
    name.dispose();
    email.dispose();
    phone.dispose();
    password.dispose();
    super.dispose();
  }

  Future<void> submit() async {
    if (!form.currentState!.validate()) return;
    if (!accepted) {
      showError(context, 'Accept the Terms and Privacy Policy.');
      return;
    }
    setState(() => busy = true);
    try {
      final id = await context.read<MarketliftState>().repository.register(
        name.text,
        email.text,
        phone.text,
        password.text,
      );
      if (mounted) context.push('/verify/$id');
    } catch (error) {
      if (mounted) showError(context, error);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return _AuthFrame(
      title: app.t('Criar conta', 'Create your account'),
      subtitle: app.t(
        'Leva menos de um minuto. Vamos enviar um código por e-mail.',
        'It takes under a minute. We will email you a verification code.',
      ),
      children: [
        Form(
          key: form,
          child: Column(
            children: [
              TextFormField(
                controller: name,
                textCapitalization: TextCapitalization.words,
                textInputAction: TextInputAction.next,
                decoration: InputDecoration(
                  labelText: app.t('Nome completo', 'Full name'),
                  prefixIcon: const Icon(Icons.person_outline_rounded),
                ),
                validator: (v) => (v ?? '').trim().length < 2
                    ? 'Enter your full name.'
                    : null,
              ),
              const FieldGap(),
              TextFormField(
                controller: email,
                keyboardType: TextInputType.emailAddress,
                textInputAction: TextInputAction.next,
                decoration: const InputDecoration(
                  labelText: 'Email',
                  prefixIcon: Icon(Icons.mail_outline_rounded),
                ),
                validator: (v) =>
                    (v ?? '').contains('@') ? null : 'Invalid email.',
              ),
              const FieldGap(),
              TextFormField(
                controller: phone,
                keyboardType: TextInputType.phone,
                textInputAction: TextInputAction.next,
                decoration: InputDecoration(
                  labelText: app.t('Telefone', 'Phone'),
                  prefixIcon: const Icon(Icons.phone_outlined),
                ),
                validator: (v) => (v ?? '').trim().length < 7
                    ? 'Enter a valid phone.'
                    : null,
              ),
              const FieldGap(),
              TextFormField(
                controller: password,
                obscureText: hidden,
                decoration: InputDecoration(
                  labelText: app.t('Senha (8+ caracteres)', 'Password (8+ chars)'),
                  prefixIcon: const Icon(Icons.lock_outline_rounded),
                  suffixIcon: IconButton(
                    tooltip: hidden ? 'Show password' : 'Hide password',
                    icon: Icon(
                      hidden
                          ? Icons.visibility_outlined
                          : Icons.visibility_off_outlined,
                    ),
                    onPressed: () => setState(() => hidden = !hidden),
                  ),
                ),
                validator: (v) =>
                    (v ?? '').length < 8 ? 'Use at least 8 characters.' : null,
              ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        CheckboxListTile(
          contentPadding: EdgeInsets.zero,
          controlAffinity: ListTileControlAffinity.leading,
          value: accepted,
          onChanged: (value) => setState(() => accepted = value ?? false),
          title: Text(
            app.t(
              'Aceito os Termos de Uso e Política de Privacidade',
              'I agree to the Terms and Privacy Policy',
            ),
            style: const TextStyle(fontSize: 13.5, height: 1.4),
          ),
        ),
        const SizedBox(height: 12),
        FilledButton(
          onPressed: busy ? null : submit,
          child: busy
              ? const SizedBox(
                  width: 22,
                  height: 22,
                  child: CircularProgressIndicator(strokeWidth: 2.4),
                )
              : Text(app.t('Criar conta', 'Create account')),
        ),
        const _GoogleSection(),
        const SizedBox(height: 14),
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text(
              app.t('Já tem conta?', 'Already registered?'),
              style: TextStyle(color: context.muted),
            ),
            TextButton(
              onPressed: () => context.pop(),
              child: Text(app.t('Entrar', 'Sign in')),
            ),
          ],
        ),
      ],
    );
  }
}

class VerifyScreen extends StatefulWidget {
  const VerifyScreen({required this.id, super.key});
  final String id;
  @override
  State<VerifyScreen> createState() => _VerifyScreenState();
}

class _VerifyScreenState extends State<VerifyScreen> {
  final code = TextEditingController();
  bool busy = false;
  @override
  void dispose() {
    code.dispose();
    super.dispose();
  }

  Future<void> submit() async {
    if (code.text.length != 6 || busy) return;
    setState(() => busy = true);
    try {
      final app = context.read<MarketliftState>();
      final user = await app.repository.verifyEmail(widget.id, code.text);
      await app.verified(user);
      if (mounted) context.go('/account');
    } catch (error) {
      if (mounted) showError(context, error);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return _AuthFrame(
      showBrand: false,
      title: app.t('Verifique seu e-mail', 'Verify your email'),
      subtitle: app.t(
        'Digite o código de seis dígitos enviado ao seu e-mail.',
        'Enter the six-digit code we sent to your email.',
      ),
      children: [
        TextField(
          controller: code,
          maxLength: 6,
          autofocus: true,
          keyboardType: TextInputType.number,
          inputFormatters: [FilteringTextInputFormatter.digitsOnly],
          textAlign: TextAlign.center,
          onChanged: (_) {
            setState(() {});
            if (code.text.length == 6) submit();
          },
          style: const TextStyle(
            fontSize: 32,
            fontWeight: FontWeight.w800,
            letterSpacing: 14,
          ),
          decoration: const InputDecoration(counterText: '', hintText: '------'),
        ),
        const SizedBox(height: 20),
        FilledButton(
          onPressed: busy || code.text.length != 6 ? null : submit,
          child: busy
              ? const SizedBox(
                  width: 22,
                  height: 22,
                  child: CircularProgressIndicator(strokeWidth: 2.4),
                )
              : Text(app.t('Verificar e continuar', 'Verify and continue')),
        ),
      ],
    );
  }
}

/// Accepts either the bare token or the full link from the reset email.
String extractResetToken(String input) {
  final value = input.trim();
  final uri = Uri.tryParse(value);
  final fromQuery = uri?.queryParameters['token'];
  if (fromQuery != null && fromQuery.isNotEmpty) return fromQuery;
  return value;
}

class PasswordResetScreen extends StatefulWidget {
  const PasswordResetScreen({this.token = '', super.key});
  final String token;
  @override
  State<PasswordResetScreen> createState() => _PasswordResetScreenState();
}

enum _ResetStep { request, confirm, done }

class _PasswordResetScreenState extends State<PasswordResetScreen> {
  final form = GlobalKey<FormState>();
  final identifier = TextEditingController();
  final token = TextEditingController();
  final password = TextEditingController();
  final confirm = TextEditingController();
  late _ResetStep step;
  bool busy = false;
  bool hidden = true;

  @override
  void initState() {
    super.initState();
    token.text = widget.token;
    step = widget.token.isEmpty ? _ResetStep.request : _ResetStep.confirm;
  }

  @override
  void dispose() {
    identifier.dispose();
    token.dispose();
    password.dispose();
    confirm.dispose();
    super.dispose();
  }

  Future<void> request() async {
    if (identifier.text.trim().isEmpty || busy) return;
    setState(() => busy = true);
    try {
      await context.read<MarketliftState>().repository.requestReset(
        identifier.text,
      );
      if (mounted) setState(() => step = _ResetStep.confirm);
    } catch (error) {
      if (mounted) showError(context, error);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> update() async {
    if (!form.currentState!.validate() || busy) return;
    setState(() => busy = true);
    try {
      await context.read<MarketliftState>().repository.confirmReset(
        extractResetToken(token.text),
        password.text,
      );
      if (mounted) setState(() => step = _ResetStep.done);
    } catch (error) {
      if (mounted) showError(context, error);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Widget _spinnerOr(String label) => busy
      ? const SizedBox(
          width: 22,
          height: 22,
          child: CircularProgressIndicator(strokeWidth: 2.4),
        )
      : Text(label);

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    final title = switch (step) {
      _ResetStep.request => app.t('Recuperar senha', 'Reset your password'),
      _ResetStep.confirm => app.t('Crie uma nova senha', 'Create a new password'),
      _ResetStep.done => app.t('Senha atualizada', 'Password updated'),
    };
    final subtitle = switch (step) {
      _ResetStep.request => app.t(
        'Informe seu e-mail ou telefone para receber instruções.',
        'Enter your email or phone and we will send instructions.',
      ),
      _ResetStep.confirm => app.t(
        'Se existir uma conta, enviamos um link. Cole o link ou o código abaixo.',
        'If an account exists, we sent a link. Paste the link or code below.',
      ),
      _ResetStep.done => app.t(
        'Entre com sua nova senha.',
        'Sign in with your new password.',
      ),
    };
    return _AuthFrame(
      showBrand: false,
      title: title,
      subtitle: subtitle,
      children: switch (step) {
        _ResetStep.request => [
          TextField(
            controller: identifier,
            keyboardType: TextInputType.emailAddress,
            textInputAction: TextInputAction.done,
            autofillHints: const [AutofillHints.email],
            onSubmitted: (_) => request(),
            decoration: InputDecoration(
              labelText: app.t('E-mail ou telefone', 'Email or phone'),
              prefixIcon: const Icon(Icons.alternate_email_rounded),
            ),
          ),
          const SizedBox(height: 18),
          FilledButton(
            onPressed: busy ? null : request,
            child: _spinnerOr(
              app.t('Enviar instruções', 'Send reset instructions'),
            ),
          ),
          const SizedBox(height: 8),
          TextButton(
            onPressed: () => setState(() => step = _ResetStep.confirm),
            child: Text(app.t('Já tenho o link', 'I already have a link')),
          ),
        ],
        _ResetStep.confirm => [
          Form(
            key: form,
            child: Column(
              children: [
                TextFormField(
                  controller: token,
                  autocorrect: false,
                  enableSuggestions: false,
                  textInputAction: TextInputAction.next,
                  decoration: InputDecoration(
                    labelText: app.t('Link ou código', 'Link or code'),
                    prefixIcon: const Icon(Icons.link_rounded),
                    suffixIcon: IconButton(
                      tooltip: app.t('Colar', 'Paste'),
                      icon: const Icon(Icons.content_paste_rounded),
                      onPressed: () async {
                        final data = await Clipboard.getData(
                          Clipboard.kTextPlain,
                        );
                        if (data?.text != null) {
                          setState(() => token.text = data!.text!.trim());
                        }
                      },
                    ),
                  ),
                  validator: (value) => extractResetToken(value ?? '').isEmpty
                      ? app.t(
                          'Cole o link do e-mail.',
                          'Paste the link from your email.',
                        )
                      : null,
                ),
                const FieldGap(),
                TextFormField(
                  controller: password,
                  obscureText: hidden,
                  autofillHints: const [AutofillHints.newPassword],
                  textInputAction: TextInputAction.next,
                  decoration: InputDecoration(
                    labelText: app.t('Nova senha', 'New password'),
                    prefixIcon: const Icon(Icons.lock_outline_rounded),
                    suffixIcon: IconButton(
                      tooltip: hidden
                          ? app.t('Mostrar senha', 'Show password')
                          : app.t('Ocultar senha', 'Hide password'),
                      icon: Icon(
                        hidden
                            ? Icons.visibility_outlined
                            : Icons.visibility_off_outlined,
                      ),
                      onPressed: () => setState(() => hidden = !hidden),
                    ),
                  ),
                  validator: (value) => (value ?? '').length < 8
                      ? app.t(
                          'Use pelo menos 8 caracteres.',
                          'Use at least 8 characters.',
                        )
                      : null,
                ),
                const FieldGap(),
                TextFormField(
                  controller: confirm,
                  obscureText: hidden,
                  autofillHints: const [AutofillHints.newPassword],
                  decoration: InputDecoration(
                    labelText: app.t('Confirmar senha', 'Confirm password'),
                    prefixIcon: const Icon(Icons.lock_reset_rounded),
                  ),
                  validator: (value) => value != password.text
                      ? app.t(
                          'As senhas não coincidem.',
                          'Passwords do not match.',
                        )
                      : null,
                  onFieldSubmitted: (_) => update(),
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          FilledButton(
            onPressed: busy ? null : update,
            child: _spinnerOr(app.t('Atualizar senha', 'Update password')),
          ),
          const SizedBox(height: 8),
          TextButton(
            onPressed: () => setState(() => step = _ResetStep.request),
            child: Text(app.t('Enviar novo link', 'Send a new link')),
          ),
        ],
        _ResetStep.done => [
          Panel(
            color: context.tint,
            child: Row(
              children: [
                Icon(Icons.check_circle_outline_rounded, color: context.brand),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    app.t(
                      'Sua senha foi alterada com sucesso.',
                      'Your password was changed.',
                    ),
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          FilledButton(
            onPressed: () => context.go('/sign-in'),
            child: Text(app.t('Entrar', 'Sign in')),
          ),
        ],
      },
    );
  }
}

class AccountScreen extends StatelessWidget {
  const AccountScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    if (!app.signedIn) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          PageHeader(app.t('Conta', 'Account')),
          Expanded(
            child: SignInPrompt(
              icon: Icons.person_outline_rounded,
              title: app.t('Sua conta Marketlift', 'Your Marketlift account'),
              description: app.t(
                'Entre para salvar anúncios, conversar e vender.',
                'Sign in to save listings, chat with sellers and sell.',
              ),
            ),
          ),
        ],
      );
    }
    final account = app.account!;
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 28),
      children: [
        PageHeader(app.t('Conta', 'Account')),
        Panel(
          child: Row(
            children: [
              CircleAvatar(
                radius: 30,
                backgroundColor: context.brand,
                child: Text(
                  account.name.isEmpty ? '?' : account.name[0].toUpperCase(),
                  style: TextStyle(
                    color: context.colors.onPrimary,
                    fontSize: 24,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      account.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 18,
                        letterSpacing: -0.3,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      account.email,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(color: context.muted, fontSize: 13.5),
                    ),
                    if (account.verified) ...[
                      const SizedBox(height: 8),
                      StatusPill(
                        app.t('E-mail verificado', 'Email verified'),
                        tone: PillTone.success,
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 20),
        _group(context, [
          _item(
            context,
            Icons.favorite_border_rounded,
            app.t('Anúncios salvos', 'Saved listings'),
            '/saved',
          ),
          _item(
            context,
            Icons.notifications_none_rounded,
            app.t('Notificações', 'Notifications'),
            '/notifications',
            badge: app.unreadNotifications,
          ),
          _item(
            context,
            Icons.receipt_long_outlined,
            app.t('Meus pedidos', 'My orders'),
            '/orders',
          ),
        ]),
        const SizedBox(height: 14),
        _group(context, [
          _item(
            context,
            Icons.storefront_outlined,
            app.t('Minhas vendas', 'My selling'),
            '/sell',
            orange: true,
          ),
          if (account.sellerId != null)
            _item(
              context,
              Icons.verified_user_outlined,
              app.t('Verificação do vendedor', 'Seller verification'),
              '/seller-verification',
              orange: true,
            ),
        ]),
        const SizedBox(height: 14),
        _group(context, [
          _item(
            context,
            Icons.tune_rounded,
            app.t('Preferências e idioma', 'Preferences & language'),
            '/settings',
          ),
        ]),
        const SizedBox(height: 22),
        OutlinedButton.icon(
          onPressed: () async {
            try {
              await app.signOut();
              if (context.mounted) context.go('/');
            } catch (error) {
              if (context.mounted) showError(context, error);
            }
          },
          icon: const Icon(Icons.logout_rounded),
          label: Text(app.t('Sair', 'Sign out')),
        ),
      ],
    );
  }

  Widget _group(BuildContext context, List<Widget> rows) => Panel(
    padding: EdgeInsets.zero,
    child: Column(
      children: [
        for (final (i, row) in rows.indexed) ...[
          if (i > 0) Divider(indent: 68),
          row,
        ],
      ],
    ),
  );

  Widget _item(
    BuildContext context,
    IconData icon,
    String title,
    String url, {
    int badge = 0,
    bool orange = false,
  }) => InkWell(
    onTap: () => context.push(url),
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      child: Row(
        children: [
          IconBadge(icon, size: 40, orange: orange),
          const SizedBox(width: 14),
          Expanded(
            child: Text(
              title,
              style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15),
            ),
          ),
          if (badge > 0)
            Badge.count(
              count: badge,
              backgroundColor: accent,
              textColor: deepNavy,
            ),
          const SizedBox(width: 6),
          Icon(Icons.chevron_right_rounded, color: context.muted),
        ],
      ),
    ),
  );
}

class PreferencesScreen extends StatefulWidget {
  const PreferencesScreen({super.key});
  @override
  State<PreferencesScreen> createState() => _PreferencesScreenState();
}

class _PreferencesScreenState extends State<PreferencesScreen> {
  Future<Map<String, dynamic>>? future;
  String? _loadedForAccount;
  Map<String, dynamic> values = {};
  bool saving = false;

  Future<void> toggle(String key, bool value) async {
    final previous = Map<String, dynamic>.of(values);
    setState(() {
      values[key] = value;
      saving = true;
    });
    try {
      final result = await context
          .read<MarketliftState>()
          .repository
          .updateSettings({key: value});
      if (mounted) setState(() => values = result);
    } catch (error) {
      if (mounted) {
        setState(() => values = previous);
        showError(context, error);
      }
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    if (_loadedForAccount != app.account?.id) {
      _loadedForAccount = app.account?.id;
      values = {};
      future = app.signedIn
          ? app.repository.settings()
          : Future.value(<String, dynamic>{});
    }
    return Scaffold(
      appBar: AppBar(title: Text(app.t('Preferências', 'Preferences'))),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
        children: [
          SectionHeading('Language / Idioma'),
          SegmentedButton<String>(
            showSelectedIcon: false,
            selected: {app.language},
            segments: const [
              ButtonSegment(value: 'pt', label: Text('Português')),
              ButtonSegment(value: 'en', label: Text('English')),
            ],
            onSelectionChanged: (selection) => app.setLanguage(selection.first),
          ),
          const SizedBox(height: 28),
          SectionHeading(app.t('Notificações por e-mail', 'Email notifications')),
          if (!app.signedIn)
            Panel(
              child: Text(
                app.t(
                  'Entre para gerenciar suas notificações.',
                  'Sign in to manage notifications.',
                ),
              ),
            )
          else
            AsyncPanel<Map<String, dynamic>>(
              future: future!,
              builder: (context, fetched) {
                if (values.isEmpty) values = Map<String, dynamic>.of(fetched);
                Widget row(String key, String title, String description) =>
                    SwitchListTile(
                      contentPadding: const EdgeInsets.symmetric(
                        horizontal: 16,
                        vertical: 2,
                      ),
                      title: Text(
                        title,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      subtitle: Text(
                        description,
                        style: const TextStyle(fontSize: 12.5),
                      ),
                      value: values[key] == true,
                      onChanged: saving ? null : (value) => toggle(key, value),
                    );
                return Column(
                  children: [
                    Panel(
                      padding: EdgeInsets.zero,
                      child: Column(
                        children: [
                          row(
                            'emailMessages',
                            app.t(
                              'E-mail para novas mensagens',
                              'Email for new messages',
                            ),
                            app.t(
                              'Receba avisos sobre mensagens novas.',
                              'Receive email alerts for new conversations.',
                            ),
                          ),
                          const Divider(),
                          row(
                            'emailListingUpdates',
                            app.t('Atualizações dos anúncios', 'Listing updates'),
                            app.t(
                              'Moderação, vencimento e avisos importantes.',
                              'Moderation, expiry and important changes.',
                            ),
                          ),
                          const Divider(),
                          row(
                            'emailRecommendations',
                            app.t('Recomendações', 'Recommendations'),
                            app.t(
                              'Sugestões de anúncios relevantes.',
                              'Suggestions based on your interests.',
                            ),
                          ),
                          const Divider(),
                          row(
                            'marketingEmails',
                            app.t('Novidades e promoções', 'Product announcements'),
                            app.t(
                              'Notícias e campanhas ocasionais.',
                              'Occasional news and campaigns.',
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 14),
                    Panel(
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          IconBadge(Icons.phone_iphone_rounded, size: 40),
                          const SizedBox(width: 14),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  app.t('Notificações push', 'Push notifications'),
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  app.t(
                                    'Notificações em segundo plano precisam ser ativadas no '
                                        'sistema de entrega móvel.',
                                    'Background alerts require native push delivery activation.',
                                  ),
                                  style: TextStyle(
                                    color: context.muted,
                                    fontSize: 12.5,
                                    height: 1.4,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                );
              },
            ),
        ],
      ),
    );
  }
}

class NotificationScreen extends StatefulWidget {
  const NotificationScreen({super.key});
  @override
  State<NotificationScreen> createState() => _NotificationScreenState();
}

class _NotificationScreenState extends State<NotificationScreen> {
  Future<List<MarketNotification>>? future;
  String? _loadedForAccount;

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    if (_loadedForAccount != app.account?.id) {
      _loadedForAccount = app.account?.id;
      future = app.signedIn
          ? app.repository.notifications()
          : Future.value(<MarketNotification>[]);
    }
    return Scaffold(
      appBar: AppBar(title: Text(app.t('Notificações', 'Notifications'))),
      body: !app.signedIn
          ? SignInPrompt(
              icon: Icons.notifications_none_rounded,
              title: app.t('Suas notificações', 'Your notifications'),
              description: app.t(
                'Entre para ver atualizações.',
                'Sign in to see your updates.',
              ),
            )
          : AsyncPanel<List<MarketNotification>>(
              future: future!,
              builder: (context, items) => items.isEmpty
                  ? emptyState(
                      context,
                      Icons.notifications_none_rounded,
                      app.t('Tudo atualizado', 'You are all caught up'),
                      app.t(
                        'Novas notificações aparecerão aqui.',
                        'New notifications will appear here.',
                      ),
                    )
                  : ListView.separated(
                      padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
                      itemCount: items.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 10),
                      itemBuilder: (context, index) {
                        final notification = items[index];
                        return Panel(
                          color: notification.read ? null : context.tint,
                          onTap: () async {
                            try {
                              await app.repository.readNotification(
                                notification.id,
                              );
                              if (context.mounted) {
                                setState(
                                  () => future = app.repository.notifications(),
                                );
                              }
                            } catch (error) {
                              if (context.mounted) showError(context, error);
                            }
                          },
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              IconBadge(
                                notification.read
                                    ? Icons.notifications_none_rounded
                                    : Icons.notifications_active_rounded,
                                size: 40,
                                orange: !notification.read,
                              ),
                              const SizedBox(width: 14),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      notification.title,
                                      style: TextStyle(
                                        fontWeight: notification.read
                                            ? FontWeight.w600
                                            : FontWeight.w800,
                                      ),
                                    ),
                                    const SizedBox(height: 3),
                                    Text(
                                      notification.body,
                                      style: TextStyle(
                                        color: context.muted,
                                        fontSize: 13.5,
                                        height: 1.4,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        );
                      },
                    ),
            ),
    );
  }
}
