import 'package:flutter/material.dart';
import 'account_management.dart';
import 'google_sign_in_button.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';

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
      if (mounted) {
        final target = Uri.tryParse(
          GoRouterState.of(context).uri.queryParameters['returnTo'] ?? '',
        );
        if (target != null &&
            !target.hasScheme &&
            !target.hasAuthority &&
            target.path.startsWith('/') &&
            !target.path.startsWith('//')) {
          context.go(target.toString());
        } else if (context.canPop()) {
          context.pop();
        } else {
          context.go('/account');
        }
      }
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
      appBar: AppBar(title: const Brand()),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 460),
            child: ListView(
              padding: const EdgeInsets.all(24),
              shrinkWrap: true,
              children: [
                Text(
                  app.t('Bem-vindo de volta', 'Welcome back'),
                  style: const TextStyle(
                    fontSize: 26,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                const SizedBox(height: 7),
                Text(
                  app.t(
                    'Entre para conversar e salvar anúncios.',
                    'Sign in to message sellers and save listings.',
                  ),
                ),
                const SizedBox(height: 25),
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
                          labelText: app.t(
                            'E-mail ou telefone',
                            'Email or phone',
                          ),
                        ),
                        validator: (value) =>
                            value == null || value.trim().isEmpty
                            ? app.t('Informe seu e-mail.', 'Enter your email.')
                            : null,
                      ),
                      const SizedBox(height: 14),
                      TextFormField(
                        controller: password,
                        obscureText: hidden,
                        autofillHints: const [AutofillHints.password],
                        decoration: InputDecoration(
                          labelText: app.t('Senha', 'Password'),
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
                            ? app.t(
                                'Informe sua senha.',
                                'Enter your password.',
                              )
                            : null,
                        onFieldSubmitted: (_) => submit(),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 18),
                FilledButton(
                  onPressed: busy || app.authenticating ? null : submit,
                  child: busy
                      ? const CircularProgressIndicator.adaptive()
                      : Text(app.t('Entrar', 'Sign in')),
                ),
                TextButton(
                  onPressed: () => context.push('/forgot-password'),
                  child: Text(app.t('Esqueci minha senha', 'Forgot password?')),
                ),
                TextButton(
                  onPressed: () => context.push('/recover-account'),
                  child: Text(
                    app.t(
                      'Recuperar uma conta encerrada',
                      'Recover a closed account',
                    ),
                  ),
                ),
                GoogleSignInButton(disabled: busy),
                const Divider(height: 24),
                TextButton(
                  onPressed: () => context.push('/register'),
                  child: Text(
                    app.t('Criar conta no Marketlift', 'Create an account'),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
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
    InputDecoration decoration(String title) =>
        InputDecoration(labelText: title);
    return Scaffold(
      appBar: AppBar(title: Text(app.t('Criar conta', 'Create account'))),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 460),
          child: ListView(
            padding: const EdgeInsets.all(20),
            children: [
              Form(
                key: form,
                child: Column(
                  children: [
                    TextFormField(
                      controller: name,
                      textCapitalization: TextCapitalization.words,
                      decoration: decoration(
                        app.t('Nome completo', 'Full name'),
                      ),
                      validator: (v) => (v ?? '').trim().length < 2
                          ? 'Enter your full name.'
                          : null,
                    ),
                    const SizedBox(height: 13),
                    TextFormField(
                      controller: email,
                      keyboardType: TextInputType.emailAddress,
                      decoration: decoration('Email'),
                      validator: (v) =>
                          (v ?? '').contains('@') ? null : 'Invalid email.',
                    ),
                    const SizedBox(height: 13),
                    TextFormField(
                      controller: phone,
                      keyboardType: TextInputType.phone,
                      decoration: decoration(app.t('Telefone', 'Phone')),
                      validator: (v) => (v ?? '').trim().length < 7
                          ? 'Enter a valid phone.'
                          : null,
                    ),
                    const SizedBox(height: 13),
                    TextFormField(
                      controller: password,
                      obscureText: true,
                      decoration: decoration(
                        app.t('Senha (8+ caracteres)', 'Password (8+ chars)'),
                      ),
                      validator: (v) => (v ?? '').length < 8
                          ? 'Use at least 8 characters.'
                          : null,
                    ),
                  ],
                ),
              ),
              ListTile(
                title: Text(app.t('País do cadastro', 'Registration country')),
                subtitle: Text(
                  textOf(app.market['countryName'], app.countryCode),
                ),
                onTap: () => context.push('/markets'),
              ),
              Wrap(
                children: [
                  TextButton(
                    onPressed: () => openPolicy(context, 'terms'),
                    child: Text(app.t('Termos de Uso', 'Terms of use')),
                  ),
                  TextButton(
                    onPressed: () => openPolicy(context, 'privacy'),
                    child: Text(app.t('Privacidade', 'Privacy policy')),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                value: accepted,
                onChanged: (value) => setState(() => accepted = value ?? false),
                title: Text(
                  app.t(
                    'Aceito os Termos de Uso e Política de Privacidade',
                    'I agree to the Terms and Privacy Policy',
                  ),
                  style: const TextStyle(fontSize: 13),
                ),
              ),
              const SizedBox(height: 10),
              FilledButton(
                onPressed: busy || app.authenticating ? null : submit,
                child: Text(app.t('Criar conta', 'Create account')),
              ),
              GoogleSignInButton(disabled: busy),
            ],
          ),
        ),
      ),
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
    if (code.text.length != 6) return;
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
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Verify email')),
    body: Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 440),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.mark_email_read_outlined,
                size: 60,
                color: electric,
              ),
              const SizedBox(height: 16),
              const Text('Enter the six-digit code sent to your email.'),
              const SizedBox(height: 18),
              TextField(
                controller: code,
                maxLength: 6,
                keyboardType: TextInputType.number,
                textAlign: TextAlign.center,
                decoration: const InputDecoration(
                  labelText: 'Email verification code',
                ),
              ),
              const SizedBox(height: 12),
              FilledButton(
                onPressed: busy ? null : submit,
                child: const Text('Verify and continue'),
              ),
              TextButton(
                onPressed: busy
                    ? null
                    : () async {
                        setState(() => busy = true);
                        try {
                          await context
                              .read<MarketliftState>()
                              .repository
                              .resendVerification(widget.id);
                          if (context.mounted)
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(
                                content: Text('Código reenviado / Code resent'),
                              ),
                            );
                        } catch (e) {
                          if (context.mounted) showError(context, e);
                        } finally {
                          if (mounted) setState(() => busy = false);
                        }
                      },
                child: const Text('Reenviar código / Resend code'),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

class PasswordResetScreen extends StatefulWidget {
  const PasswordResetScreen({super.key});
  @override
  State<PasswordResetScreen> createState() => _PasswordResetScreenState();
}

class _PasswordResetScreenState extends State<PasswordResetScreen> {
  final identifier = TextEditingController();
  bool sent = false;
  @override
  void dispose() {
    identifier.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Password recovery')),
    body: Padding(
      padding: const EdgeInsets.all(22),
      child: Column(
        children: [
          Text(
            sent
                ? 'If an account exists, recovery instructions have been sent.'
                : 'Enter your email or phone to request a password reset.',
          ),
          const SizedBox(height: 16),
          TextField(
            controller: identifier,
            decoration: const InputDecoration(labelText: 'Email or phone'),
          ),
          TextButton(
            onPressed: () => context.push('/reset-password'),
            child: const Text('Já tenho o link / I have a recovery link'),
          ),
          const SizedBox(height: 14),
          FilledButton(
            onPressed: () async {
              try {
                await context.read<MarketliftState>().repository.requestReset(
                  identifier.text,
                );
                if (mounted) setState(() => sent = true);
              } catch (error) {
                if (context.mounted) showError(context, error);
              }
            },
            child: const Text('Send reset instructions'),
          ),
        ],
      ),
    ),
  );
}

class AccountScreen extends StatelessWidget {
  const AccountScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    if (!app.signedIn) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const CircleAvatar(
                radius: 36,
                child: Icon(Icons.person_outline, size: 40),
              ),
              const SizedBox(height: 15),
              Text(
                app.t('Sua conta Marketlift', 'Your Marketlift account'),
                style: const TextStyle(
                  fontSize: 21,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 10),
              FilledButton(
                onPressed: () => context.push('/sign-in'),
                child: Text(app.t('Entrar', 'Sign in')),
              ),
              TextButton(
                onPressed: () => context.push('/help'),
                child: Text(app.t('Ajuda e privacidade', 'Help and privacy')),
              ),
              TextButton(
                onPressed: () => context.push('/register'),
                child: Text(app.t('Criar uma conta', 'Create account')),
              ),
            ],
          ),
        ),
      );
    }
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: ListTile(
            contentPadding: const EdgeInsets.all(18),
            leading: const CircleAvatar(
              radius: 26,
              child: Icon(Icons.person_outline),
            ),
            title: Text(
              app.account!.name,
              style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 18),
            ),
            subtitle: Text(app.account!.email),
          ),
        ),
        const SizedBox(height: 20),
        _accountItem(
          context,
          Icons.star_outline,
          app.t('Minhas avaliações', 'My reviews'),
          '/reviews',
        ),
        _accountItem(
          context,
          Icons.person_outline,
          app.t('Editar perfil', 'Edit profile'),
          '/profile',
        ),
        _accountItem(
          context,
          Icons.lock_outline,
          app.t('Senha e segurança', 'Password and security'),
          '/security',
        ),
        _accountItem(
          context,
          Icons.support_agent,
          app.t('Suporte', 'Support'),
          '/support',
        ),
        _accountItem(
          context,
          Icons.info_outline,
          app.t('Ajuda e informações', 'Help and information'),
          '/help',
        ),
        _accountItem(
          context,
          Icons.delete_outline,
          app.t('Excluir conta e dados', 'Delete account and data'),
          '/delete-account',
        ),
        _accountItem(
          context,
          Icons.bookmark_outline,
          app.t('Buscas salvas', 'Saved searches'),
          '/saved-searches',
        ),
        _accountItem(
          context,
          Icons.favorite_outline,
          app.t('Anúncios salvos', 'Saved listings'),
          '/saved',
        ),
        _accountItem(
          context,
          Icons.notifications_none,
          app.t('Notificações', 'Notifications'),
          '/notifications',
        ),
        _accountItem(
          context,
          Icons.receipt_long_outlined,
          app.t('Meus pedidos', 'My orders'),
          '/orders',
        ),
        _accountItem(
          context,
          Icons.local_shipping_outlined,
          app.t('Minhas entregas', 'My deliveries'),
          '/delivery',
        ),
        _accountItem(
          context,
          Icons.tune,
          app.t('Preferências', 'Preferences'),
          '/settings',
        ),
        _accountItem(
          context,
          Icons.storefront_outlined,
          app.t('Minhas vendas', 'My selling'),
          '/sell',
        ),
        if (app.account?.sellerId != null)
          _accountItem(
            context,
            Icons.verified_user_outlined,
            app.t('Verificação do vendedor', 'Seller verification'),
            '/seller-verification',
          ),
        const SizedBox(height: 20),
        OutlinedButton.icon(
          onPressed: () async {
            try {
              await app.signOut();
              if (context.mounted) context.go('/');
            } catch (error) {
              if (context.mounted) showError(context, error);
            }
          },
          icon: const Icon(Icons.logout),
          label: Text(app.t('Sair', 'Sign out')),
        ),
      ],
    );
  }

  Widget _accountItem(
    BuildContext context,
    IconData icon,
    String title,
    String url,
  ) => Card(
    child: ListTile(
      minTileHeight: 55,
      leading: Icon(icon, color: electric),
      title: Text(title),
      trailing: const Icon(Icons.chevron_right),
      onTap: () => context.push(url),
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
    if (future == null || _loadedForAccount != app.account?.id) {
      _loadedForAccount = app.account?.id;
      values = {};
      future = app.signedIn
          ? app.repository.settings()
          : Future.value(<String, dynamic>{});
    }
    return Scaffold(
      appBar: AppBar(title: Text(app.t('Preferências', 'Preferences'))),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          ListTile(
            title: Text(app.t('País', 'Country')),
            subtitle: Text(textOf(app.market['countryName'], app.countryCode)),
            trailing: const Icon(Icons.public),
            onTap: () => context.push('/markets'),
          ),
          const SectionHeading('Language / Idioma'),
          SegmentedButton<String>(
            selected: {app.language},
            segments: const [
              ButtonSegment(value: 'pt', label: Text('Português')),
              ButtonSegment(value: 'en', label: Text('English')),
            ],
            onSelectionChanged: (selection) => app.setLanguage(selection.first),
          ),
          const SizedBox(height: 22),
          SectionHeading(app.t('Notificações', 'Notifications')),
          AsyncPanel<Map<String, dynamic>>(
            future: future!,
            builder: (context, fetched) {
              if (values.isEmpty) values = Map<String, dynamic>.of(fetched);
              Widget row(String key, String title, String description) =>
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(
                      title,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    subtitle: Text(
                      description,
                      style: const TextStyle(fontSize: 12),
                    ),
                    value: values[key] == true,
                    onChanged: saving ? null : (value) => toggle(key, value),
                  );
              return Column(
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
                  row(
                    'emailListingUpdates',
                    app.t('Atualizações dos anúncios', 'Listing updates'),
                    app.t(
                      'Moderação, vencimento e avisos importantes.',
                      'Moderation, expiry and important changes.',
                    ),
                  ),
                  row(
                    'emailRecommendations',
                    app.t('Recomendações', 'Recommendations'),
                    app.t(
                      'Sugestões de anúncios relevantes.',
                      'Suggestions based on your interests.',
                    ),
                  ),
                  row(
                    'marketingEmails',
                    app.t('Novidades e promoções', 'Product announcements'),
                    app.t(
                      'Notícias e campanhas ocasionais.',
                      'Occasional news and campaigns.',
                    ),
                  ),
                  const Divider(),
                  ListTile(
                    leading: const Icon(Icons.mobile_friendly_outlined),
                    title: Text(
                      app.t('Notificações push', 'Push notifications'),
                    ),
                    subtitle: Text(
                      app.t(
                        'As notificações aparecem enquanto você usa o aplicativo.',
                        'Notifications appear while you use the app.',
                      ),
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
    if (future == null || _loadedForAccount != app.account?.id) {
      _loadedForAccount = app.account?.id;
      future = app.signedIn
          ? app.repository.notifications()
          : Future.value(<MarketNotification>[]);
    }
    return Scaffold(
      appBar: AppBar(title: Text(app.t('Notificações', 'Notifications'))),
      body: !app.signedIn
          ? Center(
              child: FilledButton(
                onPressed: () => context.push('/sign-in'),
                child: Text(app.t('Entrar', 'Sign in')),
              ),
            )
          : AsyncPanel<List<MarketNotification>>(
              future: future!,
              builder: (context, items) => items.isEmpty
                  ? emptyState(
                      context,
                      Icons.notifications_none,
                      app.t('Tudo atualizado', 'You are all caught up'),
                      app.t(
                        'Novas notificações aparecerão aqui.',
                        'New notifications will appear here.',
                      ),
                    )
                  : ListView.separated(
                      itemCount: items.length,
                      separatorBuilder: (_, _) => const Divider(height: 1),
                      itemBuilder: (context, index) {
                        final notification = items[index];
                        return ListTile(
                          leading: Icon(
                            notification.read
                                ? Icons.notifications_none
                                : Icons.notifications_active,
                            color: electric,
                          ),
                          title: Text(
                            notification.title,
                            style: TextStyle(
                              fontWeight: notification.read
                                  ? FontWeight.normal
                                  : FontWeight.bold,
                            ),
                          ),
                          subtitle: Text(notification.body),
                          onTap: () async {
                            try {
                              await app.repository.readNotification(
                                notification.id,
                              );
                              if (context.mounted) {
                                setState(
                                  () => future = app.repository.notifications(),
                                );
                                final uri = Uri.tryParse(notification.href);
                                if (uri != null &&
                                    (uri.host.isEmpty ||
                                        uri.host == 'marketlift.com.br') &&
                                    (uri.scheme.isEmpty ||
                                        uri.scheme == 'https') &&
                                    uri.path.startsWith('/')) {
                                  context.push(
                                    Uri(
                                      path: uri.path,
                                      query: uri.hasQuery ? uri.query : null,
                                    ).toString(),
                                  );
                                }
                              }
                            } catch (error) {
                              if (context.mounted) showError(context, error);
                            }
                          },
                        );
                      },
                    ),
            ),
    );
  }
}
