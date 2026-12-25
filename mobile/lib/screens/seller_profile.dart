import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';

import '../core/marketlift_state.dart';
import '../data/marketlift_repository.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';
import 'account_management.dart';

class SellerProfileScreen extends StatefulWidget {
  const SellerProfileScreen({required this.id, super.key});
  final String id;
  @override
  State<SellerProfileScreen> createState() => _SellerProfileScreenState();
}

class _SellerProfileScreenState extends State<SellerProfileScreen> {
  Future<Map<String, dynamic>>? future;
  bool busy = false;
  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    future ??= app.repository.publicSeller(widget.id);
    return Scaffold(
      appBar: AppBar(title: Text(app.t('Vendedor', 'Seller'))),
      body: AsyncPanel<Map<String, dynamic>>(
        future: future!,
        builder: (context, data) {
          final seller = objectOf(data['seller']);
          if (seller.isEmpty)
            return Center(
              child: Text(app.t('Vendedor indisponível', 'Seller unavailable')),
            );
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                textOf(seller['name']),
                style: Theme.of(context).textTheme.headlineSmall,
              ),
              Text(textOf(seller['bio'])),
              Text(
                '${seller['rating']} ★ · ${seller['reviews']} ${app.t('avaliações', 'reviews')}',
              ),
              Wrap(
                spacing: 8,
                children: [
                  OutlinedButton(
                    onPressed: busy
                        ? null
                        : () async {
                            if (!app.signedIn) {
                              context.push('/sign-in');
                              return;
                            }
                            setState(() => busy = true);
                            try {
                              await app.repository.followSeller(
                                widget.id,
                                seller['isFollowed'] != true,
                              );
                              if (mounted)
                                setState(
                                  () => future = app.repository.publicSeller(
                                    widget.id,
                                  ),
                                );
                            } catch (e) {
                              if (context.mounted) showError(context, e);
                            } finally {
                              if (mounted) setState(() => busy = false);
                            }
                          },
                    child: Text(
                      seller['isFollowed'] == true
                          ? app.t('Deixar de seguir', 'Unfollow')
                          : app.t('Seguir', 'Follow'),
                    ),
                  ),
                  TextButton(
                    onPressed: () =>
                        context.push('/report/seller/${widget.id}'),
                    child: Text(app.t('Denunciar', 'Report')),
                  ),
                  if (app.signedIn && app.account?.sellerId != widget.id)
                    TextButton(
                      onPressed: () async {
                        await Navigator.push(
                          context,
                          MaterialPageRoute<void>(
                            builder: (c) => ActionForm(
                              title: app.t('Avaliar vendedor', 'Review seller'),
                              fields: const ['rating', 'comment'],
                              labels: const {
                                'rating': 'Nota / Rating',
                                'comment': 'Comentário / Comment',
                              },
                              choices: const {
                                'rating': {
                                  '1': '1 ★',
                                  '2': '2 ★',
                                  '3': '3 ★',
                                  '4': '4 ★',
                                  '5': '5 ★',
                                },
                              },
                              validators: {
                                'rating': requiredText,
                                'comment': requiredText,
                              },
                              submit: (v) async {
                                await app.repository.addReview(
                                  widget.id,
                                  int.parse(v['rating']!),
                                  v['comment']!.trim(),
                                );
                                if (c.mounted) Navigator.pop(c);
                              },
                            ),
                          ),
                        );
                        if (mounted)
                          setState(
                            () =>
                                future = app.repository.publicSeller(widget.id),
                          );
                      },
                      child: Text(app.t('Avaliar', 'Write review')),
                    ),
                ],
              ),
              SectionHeading(app.t('Avaliações', 'Reviews')),
              for (final review in listOfObjects(data['sellerReviews']))
                ReviewCard(review: review),
              SectionHeading(app.t('Anúncios', 'Listings')),
              _SellerListingsPage(
                key: ValueKey(widget.id),
                sellerId: widget.id,
                initialListings: listOfObjects(data['listings']),
              ),
            ],
          );
        },
      ),
    );
  }
}

/// Public storefront pagination. Only 24 listings are rendered at once,
/// while the server's one-row lookahead drives next-page eligibility.
class _SellerListingsPage extends StatefulWidget {
  const _SellerListingsPage({
    required this.sellerId,
    required this.initialListings,
    super.key,
  });
  final String sellerId;
  final List<Map<String, dynamic>> initialListings;

  @override
  State<_SellerListingsPage> createState() => _SellerListingsPageState();
}

class _SellerListingsPageState extends State<_SellerListingsPage> {
  int offset = 0;
  Future<List<Map<String, dynamic>>>? future;

  void load(int nextOffset) {
    final repo = context.read<MarketliftState>().repository;
    setState(() {
      offset = nextOffset;
      future = repo.publicSellerListings(widget.sellerId, offset: offset);
    });
  }

  Widget content(
    BuildContext context,
    List<Map<String, dynamic>> rows, {
    required bool loading,
    required bool failed,
  }) {
    final app = context.watch<MarketliftState>();
    return Column(
      children: [
        if (loading)
          const Padding(
            padding: EdgeInsets.all(20),
            child: CircularProgressIndicator.adaptive(),
          )
        else if (failed)
          TextButton(
            onPressed: () => load(offset),
            child: Text(app.t('Tentar novamente', 'Try again')),
          )
        else if (rows.isEmpty)
          Text(app.t('Nenhum anúncio disponível', 'No listings available'))
        else
          for (final raw in rows.take(sellerListingPageSize))
            ListTile(
              title: Text(textOf(raw['title'])),
              subtitle: Text(money(raw['price'])),
              onTap: () => context.push('/listing/${raw['slug']}'),
            ),
        if (offset > 0 || rows.length > sellerListingPageSize)
          Wrap(
            spacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              TextButton(
                onPressed: offset > 0 && !loading
                    ? () => load(offset - sellerListingPageSize)
                    : null,
                child: Text(app.t('Anúncios anteriores', 'Previous listings')),
              ),
              Text(
                app.t(
                  'Página ${offset ~/ sellerListingPageSize + 1}',
                  'Page ${offset ~/ sellerListingPageSize + 1}',
                ),
              ),
              TextButton(
                onPressed:
                    !loading && !failed && rows.length > sellerListingPageSize
                    ? () => load(offset + sellerListingPageSize)
                    : null,
                child: Text(app.t('Próximos anúncios', 'Next listings')),
              ),
            ],
          ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final pending = future;
    if (pending == null) {
      return content(
        context,
        widget.initialListings,
        loading: false,
        failed: false,
      );
    }
    return FutureBuilder<List<Map<String, dynamic>>>(
      future: pending,
      builder: (context, snapshot) => content(
        context,
        snapshot.data ?? [],
        loading: snapshot.connectionState != ConnectionState.done,
        failed: snapshot.hasError,
      ),
    );
  }
}

class ReviewCard extends StatelessWidget {
  const ReviewCard({required this.review, this.action, super.key});
  final Map<String, dynamic> review;
  final Widget? action;
  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('${review['rating']} ★ · ${textOf(review['reviewerName'])}'),
          Text(textOf(review['comment'])),
          if (textOf(review['sellerReply']).isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text('↳ ${review['sellerReply']}'),
            ),
          if (action != null) action!,
        ],
      ),
    ),
  );
}

class ReviewsScreen extends StatefulWidget {
  const ReviewsScreen({this.seller = false, super.key});
  final bool seller;
  @override
  State<ReviewsScreen> createState() => _ReviewsScreenState();
}

class _ReviewsScreenState extends State<ReviewsScreen> {
  Future<List<Map<String, dynamic>>>? future;
  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    future ??= app.repository.reviews(seller: widget.seller);
    return Scaffold(
      appBar: AppBar(title: Text(app.t('Avaliações', 'Reviews'))),
      body: AsyncPanel<List<Map<String, dynamic>>>(
        future: future!,
        builder: (context, reviews) => ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (reviews.isEmpty)
              Text(app.t('Nenhuma avaliação ainda', 'No reviews yet')),
            for (final review in reviews)
              ReviewCard(
                review: review,
                action: TextButton(
                  onPressed: () async {
                    if (widget.seller) {
                      await Navigator.push(
                        context,
                        MaterialPageRoute<void>(
                          builder: (c) => ActionForm(
                            title: app.t(
                              'Responder avaliação',
                              'Reply to review',
                            ),
                            fields: const ['comment'],
                            initial: {'comment': textOf(review['sellerReply'])},
                            labels: const {'comment': 'Resposta / Reply'},
                            validators: {'comment': requiredText},
                            submit: (v) async {
                              await app.repository.replyReview(
                                textOf(review['id']),
                                v['comment']!.trim(),
                              );
                              if (c.mounted) Navigator.pop(c);
                            },
                          ),
                        ),
                      );
                    } else {
                      final yes = await showDialog<bool>(
                        context: context,
                        builder: (c) => AlertDialog(
                          title: Text(
                            app.t('Excluir avaliação?', 'Delete review?'),
                          ),
                          actions: [
                            TextButton(
                              onPressed: () => Navigator.pop(c, false),
                              child: Text(app.t('Cancelar', 'Cancel')),
                            ),
                            FilledButton(
                              onPressed: () => Navigator.pop(c, true),
                              child: Text(app.t('Excluir', 'Delete')),
                            ),
                          ],
                        ),
                      );
                      if (yes != true) return;
                      try {
                        await app.repository.deleteReview(textOf(review['id']));
                      } catch (e) {
                        if (context.mounted) showError(context, e);
                        return;
                      }
                    }
                    if (mounted)
                      setState(
                        () => future = app.repository.reviews(
                          seller: widget.seller,
                        ),
                      );
                  },
                  child: Text(
                    widget.seller
                        ? app.t('Responder', 'Reply')
                        : app.t('Excluir', 'Delete'),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class SellerEditProfileScreen extends StatefulWidget {
  const SellerEditProfileScreen({super.key});
  @override
  State<SellerEditProfileScreen> createState() =>
      _SellerEditProfileScreenState();
}

class _SellerEditProfileScreenState extends State<SellerEditProfileScreen> {
  Future<Map<String, dynamic>>? future;
  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    future ??= app.repository.sellerProfile();
    return AsyncPanel<Map<String, dynamic>>(
      future: future!,
      builder: (context, p) => ActionForm(
        title: app.t('Perfil da loja', 'Store profile'),
        fields: const [
          'displayName',
          'bio',
          'storeAddress',
          'publicPhone',
          'opensAt',
          'closesAt',
        ],
        labels: const {
          'displayName': 'Nome da loja / Store name',
          'bio': 'Sobre a loja / About',
          'storeAddress': 'Endereço / Address',
          'publicPhone': 'Telefone público / Public phone',
          'opensAt': 'Abre (HH:MM) / Opens',
          'closesAt': 'Fecha (HH:MM) / Closes',
        },
        initial: {
          'displayName': textOf(p['name']),
          for (final key in [
            'bio',
            'storeAddress',
            'publicPhone',
            'opensAt',
            'closesAt',
          ])
            key: textOf(p[key == 'publicPhone' ? 'phone' : key]),
        },
        validators: {'displayName': requiredText},
        submit: (values) async {
          await app.repository.updateSellerProfile(values);
          if (context.mounted) context.pop();
        },
      ),
    );
  }
}

class SellerSettingsScreen extends StatefulWidget {
  const SellerSettingsScreen({super.key});
  @override
  State<SellerSettingsScreen> createState() => _SellerSettingsScreenState();
}

class _SellerSettingsScreenState extends State<SellerSettingsScreen> {
  Future<Map<String, dynamic>>? future;
  bool busy = false;
  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    future ??= app.repository.sellerSettings();
    return Scaffold(
      appBar: AppBar(
        title: Text(app.t('Preferências da loja', 'Store preferences')),
      ),
      body: AsyncPanel<Map<String, dynamic>>(
        future: future!,
        builder: (context, values) => ListView(
          children: [
            for (final entry in {
              'newInquiry': app.t('Novas consultas', 'New inquiries'),
              'listingStatus': app.t('Status dos anúncios', 'Listing status'),
              'performance': app.t('Desempenho', 'Performance'),
              'autoRenew': app.t('Renovação automática', 'Auto renew'),
              'showPhone': app.t('Mostrar telefone', 'Show phone'),
              'vacation': app.t('Modo férias', 'Vacation mode'),
            }.entries)
              SwitchListTile(
                title: Text(entry.value),
                value: values[entry.key] == true,
                onChanged: busy
                    ? null
                    : (value) async {
                        setState(() => busy = true);
                        try {
                          final updated = await app.repository
                              .updateSellerSettings({entry.key: value});
                          if (mounted)
                            setState(() => future = Future.value(updated));
                        } catch (e) {
                          if (context.mounted) showError(context, e);
                        } finally {
                          if (mounted) setState(() => busy = false);
                        }
                      },
              ),
          ],
        ),
      ),
    );
  }
}
