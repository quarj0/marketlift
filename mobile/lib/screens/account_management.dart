import 'dart:io';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart' hide XFile;
import 'package:url_launcher/url_launcher.dart';

import '../core/marketlift_api.dart';
import '../core/marketlift_state.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';

Future<void> openPolicy(BuildContext context, String path) async {
  const allowed = {
    'privacy',
    'terms',
    'safety',
    'help',
    'help/report',
    'cookies',
  };
  if (!allowed.contains(path)) return;
  try {
    if (!await launchUrl(
      Uri.https('marketlift.com.br', '/$path'),
      mode: LaunchMode.externalApplication,
    )) {
      throw Exception(
        'Não foi possível abrir a página. / Could not open page.',
      );
    }
  } catch (error) {
    if (context.mounted) showError(context, error);
  }
}

class LegalScreen extends StatelessWidget {
  const LegalScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return Scaffold(
      appBar: AppBar(
        title: Text(app.t('Ajuda e informações', 'Help and information')),
      ),
      body: ListView(
        children: [
          for (final entry in {
            'privacy': app.t('Política de Privacidade', 'Privacy policy'),
            'terms': app.t('Termos de Uso', 'Terms of use'),
            'safety': app.t('Segurança', 'Safety'),
            'help': app.t('Central de ajuda', 'Help centre'),
            'help/report': app.t(
              'Solicitar exclusão de dados sem entrar',
              'Request data deletion without signing in',
            ),
            'cookies': app.t('Política de cookies', 'Cookie policy'),
          }.entries)
            ListTile(
              title: Text(entry.value),
              trailing: const Icon(Icons.open_in_new),
              onTap: () => openPolicy(context, entry.key),
            ),
          ListTile(
            title: Text(app.t('Sobre o Marketlift', 'About Marketlift')),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => context.push('/about'),
          ),
          const AboutListTile(
            applicationName: 'Marketlift',
            applicationLegalese: 'Marketlift Company LTDA',
          ),
        ],
      ),
    );
  }
}

class AboutScreen extends StatelessWidget {
  const AboutScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    final sections = [
      (
        app.t(
          'Um marketplace feito para o Brasil',
          'A marketplace made for Brazil',
        ),
        app.t(
          'O Marketlift ajuda compradores a encontrar veículos, imóveis, celulares, eletrônicos, moda e itens do dia a dia anunciados por vendedores em todo o Brasil. As ferramentas de busca e localização facilitam a descoberta de anúncios relevantes por perto.',
          'Marketlift helps buyers find vehicles, property, phones, electronics, fashion and everyday items listed by sellers across Brazil. Search and location tools make nearby listings easier to discover.',
        ),
      ),
      (
        app.t('Como o Marketlift funciona', 'How Marketlift works'),
        app.t(
          'Os vendedores publicam anúncios e os compradores interessados podem entrar em contato pelo marketplace. Alguns anúncios elegíveis podem oferecer checkout online e recursos de entrega do Marketlift, enquanto outras transações são combinadas diretamente entre comprador e vendedor.',
          'Sellers publish listings and interested buyers can contact them through the marketplace. Some eligible listings can offer online checkout and Marketlift delivery, while other transactions are arranged directly between buyer and seller.',
        ),
      ),
      (
        app.t(
          'O que o nome Marketlift representa',
          'What the Marketlift name stands for',
        ),
        app.t(
          'O Marketlift Brasil é um marketplace local disponível em marketlift.com.br, operado pela Marketlift Company LTDA.',
          'Marketlift Brazil is a local marketplace at marketlift.com.br, operated by Marketlift Company LTDA.',
        ),
      ),
      (
        app.t('Informações da empresa', 'Company information'),
        'Marketlift Company LTDA · CNPJ 69.204.820/0001-00 · Rua Ledoina Denis Ramires, 61, Casa 5, Vila Franca, São Paulo - SP, CEP 05776-440, Brasil.',
      ),
    ];
    return Scaffold(
      appBar: AppBar(
        title: Text(app.t('Sobre o Marketlift', 'About Marketlift')),
      ),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Text(
            app.t('Sobre o Marketlift Brasil', 'About Marketlift Brazil'),
            style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w900),
          ),
          const SizedBox(height: 12),
          Text(
            app.t(
              'O Marketlift é um marketplace online brasileiro onde pessoas e empresas publicam e descobrem anúncios classificados locais.',
              'Marketlift is a Brazilian online marketplace where people and businesses publish and discover local classified listings.',
            ),
            style: const TextStyle(fontSize: 16, height: 1.45),
          ),
          for (final section in sections) ...[
            const SizedBox(height: 18),
            Text(
              section.$1,
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 6),
            Text(section.$2, style: const TextStyle(height: 1.45)),
          ],
        ],
      ),
    );
  }
}

/// A reusable native form with validation, duplicate-submit protection and
/// visible retry errors. The caller owns server contracts and success behavior.
class ActionForm extends StatefulWidget {
  const ActionForm({
    required this.title,
    required this.fields,
    required this.submit,
    this.description,
    this.labels = const {},
    this.secrets = const {},
    this.initial = const {},
    this.validators = const {},
    this.button,
    this.footer,
    this.choices = const {},
    super.key,
  });
  final String title;
  final String? description;
  final List<String> fields;
  final Map<String, String> labels;
  final Set<String> secrets;
  final Map<String, String> initial;
  final Map<String, String? Function(String)> validators;
  final Future<void> Function(Map<String, String>) submit;
  final String? button;
  final Widget? footer;
  final Map<String, Map<String, String>> choices;
  @override
  State<ActionForm> createState() => _ActionFormState();
}

class _ActionFormState extends State<ActionForm> {
  final form = GlobalKey<FormState>();
  late final controls = {
    for (final key in widget.fields)
      key: TextEditingController(text: widget.initial[key] ?? ''),
  };
  bool busy = false;
  String? error;
  @override
  void dispose() {
    for (final c in controls.values) {
      c.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return Scaffold(
      appBar: AppBar(title: Text(widget.title)),
      body: Form(
        key: form,
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            if (widget.description != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 20),
                child: Text(widget.description!),
              ),
            for (final entry in controls.entries)
              Padding(
                padding: const EdgeInsets.only(bottom: 16),
                child: widget.choices.containsKey(entry.key)
                    ? DropdownButtonFormField<String>(
                        initialValue: entry.value.text.isEmpty
                            ? null
                            : entry.value.text,
                        isExpanded: true,
                        decoration: InputDecoration(
                          labelText: widget.labels[entry.key] ?? entry.key,
                        ),
                        items: widget.choices[entry.key]!.entries
                            .map(
                              (e) => DropdownMenuItem(
                                value: e.key,
                                child: Text(e.value),
                              ),
                            )
                            .toList(),
                        onChanged: busy
                            ? null
                            : (v) => entry.value.text = v ?? '',
                        validator: (v) =>
                            widget.validators[entry.key]?.call(v ?? ''),
                      )
                    : TextFormField(
                        controller: entry.value,
                        enabled: !busy,
                        obscureText: widget.secrets.contains(entry.key),
                        autocorrect: !widget.secrets.contains(entry.key),
                        enableSuggestions: !widget.secrets.contains(entry.key),
                        maxLines:
                            {
                              'bio',
                              'message',
                              'statement',
                              'comment',
                            }.contains(entry.key)
                            ? 5
                            : 1,
                        keyboardType: entry.key == 'email'
                            ? TextInputType.emailAddress
                            : entry.key == 'phone'
                            ? TextInputType.phone
                            : TextInputType.text,
                        decoration: InputDecoration(
                          labelText: widget.labels[entry.key] ?? entry.key,
                        ),
                        validator: (v) =>
                            widget.validators[entry.key]?.call(v ?? ''),
                      ),
              ),
            if (error != null)
              Semantics(
                liveRegion: true,
                child: Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: Text(
                    error!,
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                    ),
                  ),
                ),
              ),
            FilledButton(
              onPressed: busy
                  ? null
                  : () async {
                      if (!form.currentState!.validate()) return;
                      setState(() {
                        busy = true;
                        error = null;
                      });
                      try {
                        await widget.submit(
                          controls.map((k, v) => MapEntry(k, v.text)),
                        );
                      } catch (e) {
                        if (mounted) setState(() => error = e.toString());
                      } finally {
                        if (mounted) setState(() => busy = false);
                      }
                    },
              child: Text(
                busy
                    ? app.t('Aguarde…', 'Please wait…')
                    : widget.button ?? app.t('Salvar', 'Save'),
              ),
            ),
            if (widget.footer != null) widget.footer!,
          ],
        ),
      ),
    );
  }
}

String? requiredText(String value) =>
    value.trim().isEmpty ? 'Campo obrigatório / Required' : null;
String? validPassword(String value) =>
    value.length < 8 ? 'Mínimo 8 caracteres / At least 8 characters' : null;

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});
  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  Future<Map<String, dynamic>>? future;
  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    future ??= app.repository.profile();
    return AsyncPanel<Map<String, dynamic>>(
      future: future!,
      builder: (context, p) {
        final location = objectOf(p['location']);
        return ActionForm(
          title: app.t('Editar perfil', 'Edit profile'),
          fields: const [
            'fullName',
            'email',
            'phone',
            'bio',
            'state',
            'city',
            'district',
          ],
          labels: const {
            'fullName': 'Nome / Name',
            'email': 'Email',
            'phone': 'Telefone / Phone',
            'bio': 'Sobre você / Bio',
            'state': 'Estado / State',
            'city': 'Cidade / City',
            'district': 'Bairro / District',
          },
          initial: {
            'fullName': textOf(p['name']),
            'email': textOf(p['email']),
            'phone': textOf(p['phone']),
            'bio': textOf(p['bio']),
            'state': textOf(location['stateCode']),
            'city': textOf(location['city']),
            'district': textOf(location['district']),
          },
          validators: {
            'fullName': requiredText,
            'email': (v) =>
                v.contains('@') ? null : 'Email inválido / Invalid email',
          },
          submit: (values) async {
            await app.repository.updateProfile({
              ...values,
              'stateCode': values['state'],
            });
            final session = await app.repository.session();
            if (session != null) await app.verified(session);
            if (context.mounted) context.pop();
          },
          footer: TextButton.icon(
            icon: const Icon(Icons.photo_outlined),
            label: Text(app.t('Alterar foto', 'Change photo')),
            onPressed: () async {
              try {
                final photo = await ImagePicker().pickImage(
                  source: ImageSource.gallery,
                  maxWidth: 1024,
                  imageQuality: 85,
                );
                if (photo == null) return;
                final id = await app.repository.upload(photo, 'avatar');
                await app.repository.updateProfile({'avatarUploadId': id});
                if (context.mounted)
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      content: Text(app.t('Foto atualizada', 'Photo updated')),
                    ),
                  );
              } catch (error) {
                if (context.mounted) showError(context, error);
              }
            },
          ),
        );
      },
    );
  }
}

class SecurityScreen extends StatelessWidget {
  const SecurityScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return ActionForm(
      title: app.t('Senha e segurança', 'Password and security'),
      fields: const ['current', 'password'],
      secrets: const {'current', 'password'},
      labels: const {
        'current': 'Senha atual / Current password',
        'password': 'Nova senha / New password',
      },
      validators: {'current': requiredText, 'password': validPassword},
      button: app.t('Atualizar senha', 'Update password'),
      submit: (v) async {
        await app.repository.changePassword(v['current']!, v['password']!);
        if (context.mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(app.t('Senha atualizada', 'Password updated')),
            ),
          );
        }
      },
      footer: const _AccountDataActions(),
    );
  }
}

class _AccountDataActions extends StatelessWidget {
  const _AccountDataActions();

  Future<void> _download(BuildContext context) async {
    final app = context.read<MarketliftState>();
    try {
      final bytes = await app.repository.downloadActivity();
      if (bytes.isEmpty) {
        throw MarketliftFailure(
          app.t('O arquivo veio vazio.', 'The download was empty.'),
        );
      }
      final file = File(
        '${Directory.systemTemp.path}/marketlift-account-activity.ndjson',
      );
      await file.writeAsBytes(bytes, flush: true);
      await Share.shareXFiles([
        XFile(file.path, mimeType: 'application/x-ndjson'),
      ]);
    } catch (error) {
      if (context.mounted) showError(context, error);
    }
  }

  Future<void> _deactivate(BuildContext context) async {
    final app = context.read<MarketliftState>();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: Text(app.t('Desativar conta', 'Deactivate account')),
        content: Text(
          app.t(
            'Você será desconectado, seu acesso será desativado e seus anúncios deixarão de aparecer. Mensagens e registros de suporte serão mantidos. Isso não exclui seus dados. Para reativação, entre em contato com o suporte.',
            'You will be signed out, account access disabled and your listings hidden. Messages and support records remain. This does not erase your data. Contact support for reactivation.',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog, false),
            child: Text(app.t('Cancelar', 'Cancel')),
          ),
          TextButton(
            onPressed: () => Navigator.pop(dialog, true),
            child: Text(app.t('Desativar', 'Deactivate')),
          ),
        ],
      ),
    );
    if (confirmed != true || !context.mounted) return;
    try {
      await app.repository.deactivateAccount();
      try {
        await app.signOut();
      } catch (_) {}
      if (context.mounted) context.go('/');
    } catch (error) {
      if (context.mounted) showError(context, error);
    }
  }

  void _close(BuildContext context) {
    final app = context.read<MarketliftState>();
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (formContext) => ActionForm(
          title: app.t(
            'Excluir conta (recuperável)',
            'Delete account (recoverable)',
          ),
          description: app.t(
            'Isso encerra o acesso e oculta seus anúncios. Seus dados, mensagens e histórico permanecem para recuperação. Digite DELETE e sua senha. Você pode reabrir a mesma conta com um código enviado ao e-mail verificado.',
            'This closes access and hides your listings. Your details, messages and history stay available for recovery. Type DELETE and your password. You can reopen the same account with a code sent to your verified email.',
          ),
          fields: const ['confirmation', 'password'],
          secrets: const {'password'},
          labels: const {
            'confirmation': 'DELETE',
            'password': 'Senha atual / Current password',
          },
          validators: {
            'confirmation': (value) =>
                value == 'DELETE' ? null : 'Digite DELETE / Type DELETE',
          },
          button: app.t('Encerrar minha conta', 'Close my account'),
          submit: (values) async {
            await app.repository.closeAccount(
              values['confirmation']!,
              values['password']!,
            );
            try {
              await app.signOut();
            } catch (_) {}
            if (formContext.mounted) formContext.go('/');
          },
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 28),
        Text(
          app.t('Seus dados e sua conta', 'Your data and account'),
          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 8),
        Text(
          app.t(
            'Baixe seu perfil, preferências e atividade.',
            'Download your profile, preferences and activity.',
          ),
        ),
        const SizedBox(height: 12),
        OutlinedButton.icon(
          onPressed: () => _download(context),
          icon: const Icon(Icons.download_outlined),
          label: Text(app.t('Baixar minha atividade', 'Download my activity')),
        ),
        const SizedBox(height: 8),
        OutlinedButton(
          onPressed: () => _deactivate(context),
          child: Text(app.t('Desativar minha conta', 'Deactivate my account')),
        ),
        const SizedBox(height: 8),
        OutlinedButton(
          onPressed: () => _close(context),
          child: Text(
            app.t(
              'Encerrar conta de forma recuperável',
              'Close account and keep recovery',
            ),
          ),
        ),
      ],
    );
  }
}

class DeleteAccountScreen extends StatelessWidget {
  const DeleteAccountScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return ActionForm(
      title: app.t('Excluir conta e dados', 'Delete account and data'),
      description: app.t(
        'Solicite a exclusão permanente dos seus dados pessoais. Seu acesso será encerrado e a revisão de privacidade terá início. Registros de pagamentos, pedidos, segurança, disputas e verificações podem ser mantidos quando exigidos por lei. Digite DELETE para confirmar.',
        'Request permanent erasure of your personal data. Your access will end and privacy review will begin. Payments, orders, security, dispute and verification records may be retained where required by law. Type DELETE to confirm.',
      ),
      fields: const ['confirmation', 'password'],
      secrets: const {'password'},
      labels: const {
        'confirmation': 'DELETE',
        'password': 'Senha atual / Current password',
      },
      validators: {
        'confirmation': (v) =>
            v == 'DELETE' ? null : 'Digite DELETE / Type DELETE',
      },
      button: app.t(
        'Solicitar exclusão permanente',
        'Request permanent deletion',
      ),
      submit: (v) async {
        await app.repository.requestDeletion(
          v['confirmation']!,
          v['password']!,
        );
        try {
          await app.signOut();
        } catch (_) {
          /* server invalidates session */
        }
        if (context.mounted) {
          context.go('/');
          await showDialog<void>(
            context: context,
            builder: (c) => AlertDialog(
              title: Text(app.t('Solicitação recebida', 'Request received')),
              content: Text(
                app.t(
                  'Sua conta foi desconectada. A equipe de privacidade analisará a exclusão dos dados, respeitando as obrigações legais de retenção.',
                  'You have been signed out. The privacy team will review data erasure, subject to legal retention obligations.',
                ),
              ),
              actions: [
                TextButton(
                  onPressed: () => Navigator.pop(c),
                  child: const Text('OK'),
                ),
              ],
            ),
          );
        }
      },
    );
  }
}

class ReportScreen extends StatelessWidget {
  const ReportScreen({required this.type, required this.id, super.key});
  final String type;
  final String id;
  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    if (!app.signedIn)
      return Scaffold(
        appBar: AppBar(),
        body: Center(
          child: FilledButton(
            onPressed: () => context.push('/sign-in'),
            child: Text(app.t('Entrar para denunciar', 'Sign in to report')),
          ),
        ),
      );
    return ActionForm(
      title: app.t('Denunciar conteúdo', 'Report content'),
      fields: const ['reason', 'statement'],
      labels: const {
        'reason': 'Motivo / Reason',
        'statement': 'Descreva o problema / Describe the problem',
      },
      choices: const {
        'reason': {
          'fraud': 'Fraude / Scam',
          'fake_listing': 'Anúncio falso / Fake listing',
          'incorrect_info': 'Informação incorreta / Incorrect information',
          'prohibited': 'Conteúdo proibido / Prohibited content',
          'offensive': 'Abuso / Abuse',
          'duplicate': 'Spam',
          'safety': 'Segurança / Safety',
          'other': 'Outro / Other',
        },
      },
      validators: {'reason': requiredText, 'statement': requiredText},
      button: app.t('Enviar denúncia', 'Submit report'),
      submit: (v) async {
        await app.repository.report(
          type,
          id,
          v['reason']!.trim(),
          v['statement']!.trim(),
        );
        if (context.mounted) {
          context.pop();
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(
                app.t(
                  'Denúncia enviada para análise',
                  'Report submitted for review',
                ),
              ),
            ),
          );
        }
      },
    );
  }
}

class ResetConfirmScreen extends StatelessWidget {
  const ResetConfirmScreen({this.token = '', super.key});
  final String token;
  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return ActionForm(
      title: app.t('Redefinir senha', 'Reset password'),
      fields: const ['token', 'password'],
      initial: {'token': token},
      secrets: const {'token', 'password'},
      labels: const {
        'token': 'Código do link / Token from recovery link',
        'password': 'Nova senha / New password',
      },
      validators: {'token': requiredText, 'password': validPassword},
      submit: (v) async {
        await app.repository.resetPassword(v['token']!.trim(), v['password']!);
        if (context.mounted) context.go('/sign-in');
      },
    );
  }
}
