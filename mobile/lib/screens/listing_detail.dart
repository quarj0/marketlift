import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../core/marketlift_state.dart';
import '../core/listing_translation.dart';
import '../design/listing_translation_view.dart';
import '../design/marketlift_ui.dart';
import '../models/market_models.dart';

class ListingDetailScreen extends StatefulWidget {
  const ListingDetailScreen({required this.slug, super.key});
  final String slug;
  @override
  State<ListingDetailScreen> createState() => _ListingDetailScreenState();
}

class _ListingDetailScreenState extends State<ListingDetailScreen> {
  Future<MarketListing?>? _future;
  Future<Map<String, dynamic>>? _commerce;
  final _price = TextEditingController();
  int photo = 0;
  bool sending = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final repository = context.read<MarketliftState>().repository;
    _future ??= repository.listing(widget.slug)
      ..then((item) {
        if (item != null) repository.recordView(item.id);
      });
  }

  @override
  void dispose() {
    _price.dispose();
    super.dispose();
  }

  Future<void> message(MarketListing item, {double? amount}) async {
    final app = context.read<MarketliftState>();
    if (!app.signedIn) {
      context.push('/sign-in');
      return;
    }
    if (sending) return;
    setState(() => sending = true);
    try {
      final conversation = amount == null
          ? await app.repository.startConversation(item.id)
          : await app.repository.offer(
              item.id,
              amount,
              portuguese: app.portuguese,
            );
      if (mounted) context.push('/conversation/${conversation.id}');
    } catch (error) {
      if (mounted) showError(context, error);
    } finally {
      if (mounted) setState(() => sending = false);
    }
  }

  Future<void> customOffer(MarketListing item) async {
    final raw = _price.text.replaceAll('R\$', '').replaceAll(' ', '').trim();
    final value = raw.contains(',') && raw.contains('.')
        ? raw.replaceAll('.', '').replaceAll(',', '.')
        : raw.replaceAll(',', '.');
    final amount = double.tryParse(value);
    if (amount == null || amount <= 0 || amount >= item.price) {
      showError(context, 'Enter an offer below the asking price.');
      return;
    }
    await message(item, amount: amount);
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return Scaffold(
      appBar: AppBar(title: const Brand()),
      body: AsyncPanel<MarketListing?>(
        future: _future!,
        builder: (context, item) {
          if (item == null) {
            return emptyState(
              context,
              Icons.search_off_rounded,
              app.t('Anúncio indisponível', 'Listing unavailable'),
              app.t(
                'Este anúncio não está mais disponível.',
                'This listing is no longer available.',
              ),
            );
          }
          final saved = app.savedIds.contains(item.id);
          return ListingTranslationView(
            item: item,
            mode: TranslationMode.detail,
            publicSurface: true,
            builder: (context, translation) => ListView(
              children: [
                AspectRatio(
                  aspectRatio: 1.25,
                  child: Stack(
                    children: [
                      PageView.builder(
                        itemCount: item.images.isEmpty ? 1 : item.images.length,
                        onPageChanged: (index) => setState(() => photo = index),
                        itemBuilder: (_, index) => ListingPhoto(
                          item.images.isEmpty ? '' : item.images[index],
                          radius: 0,
                        ),
                      ),
                      Positioned(
                        bottom: 12,
                        right: 12,
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 6,
                          ),
                          decoration: BoxDecoration(
                            color: navy,
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Text(
                            '${photo + 1} / ${item.images.length}',
                            style: const TextStyle(color: Colors.white),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                if (item.videoUrl.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
                    child: OutlinedButton.icon(
                      onPressed: () => launchUrl(
                        Uri.parse(item.videoUrl),
                        mode: LaunchMode.externalApplication,
                      ),
                      icon: const Icon(Icons.play_circle_outline),
                      label: Text(app.t('Assistir vídeo', 'Watch video')),
                    ),
                  ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 30),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  item.formattedPrice,
                                  style: const TextStyle(
                                    fontSize: 26,
                                    fontWeight: FontWeight.w800,
                                    color: electric,
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  translation.title,
                                  style: const TextStyle(
                                    fontSize: 19,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          IconButton.filledTonal(
                            tooltip: saved
                                ? 'Remove from saved'
                                : 'Save listing',
                            onPressed: () async {
                              if (!app.signedIn) {
                                context.push('/sign-in');
                                return;
                              }
                              try {
                                await app.toggleSave(item);
                              } catch (error) {
                                if (context.mounted) showError(context, error);
                              }
                            },
                            icon: Icon(
                              saved
                                  ? Icons.favorite_rounded
                                  : Icons.favorite_border,
                              color: saved ? Colors.redAccent : null,
                            ),
                          ),
                        ],
                      ),
                      if (translation.available)
                        TextButton.icon(
                          onPressed: translation.toggle,
                          icon: const Icon(Icons.translate),
                          label: Text(
                            translation.original
                                ? app.t('Ver tradução', 'Show translation')
                                : app.t(
                                    'Traduzido automaticamente · Ver original',
                                    'Automatically translated · Show original',
                                  ),
                          ),
                        ),
                      const Divider(height: 24),
                      Row(
                        children: [
                          const Icon(
                            Icons.place_outlined,
                            size: 17,
                            color: Colors.blueGrey,
                          ),
                          const SizedBox(width: 5),
                          Expanded(
                            child: Text(
                              item.location,
                              style: const TextStyle(fontSize: 12),
                            ),
                          ),
                          const Icon(Icons.visibility_outlined, size: 17),
                          const SizedBox(width: 4),
                          Text(
                            item.views.toString(),
                            style: const TextStyle(fontSize: 12),
                          ),
                        ],
                      ),
                      const Divider(height: 24),
                      SectionHeading(app.t('Descrição', 'Description')),
                      Text(
                        translation.description,
                        style: const TextStyle(fontSize: 13.5, height: 1.5),
                      ),
                      if (item.attributes.isNotEmpty) ...[
                        const SizedBox(height: 24),
                        SectionHeading(
                          app.t('Especificações', 'Specifications'),
                        ),
                        ...item.attributes.entries.map(
                          (entry) => Padding(
                            padding: const EdgeInsets.symmetric(vertical: 7),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    entry.key.replaceAll('_', ' '),
                                    style: const TextStyle(
                                      fontSize: 11,
                                      color: Colors.blueGrey,
                                    ),
                                  ),
                                ),
                                Expanded(
                                  child: Text(
                                    textOf(entry.value),
                                    style: const TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                      const SizedBox(height: 24),
                      SectionHeading(app.t('Vendedor', 'Seller')),
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        leading: const CircleAvatar(
                          child: Icon(Icons.storefront_outlined),
                        ),
                        title: Text(item.sellerName),
                        subtitle: Text(item.location),
                        onTap: () => context.push('/seller/${item.sellerId}'),
                      ),
                      const SizedBox(height: 10),
                      SizedBox(
                        width: double.infinity,
                        child: FilledButton.icon(
                          onPressed: sending ? null : () => message(item),
                          icon: const Icon(Icons.chat_outlined),
                          label: Text(
                            app.t('Enviar mensagem', 'Message seller'),
                          ),
                        ),
                      ),
                      FutureBuilder<Map<String, dynamic>>(
                        future: _commerce ??= app.repository.listingCommerce(
                          item.id,
                        ),
                        builder: (context, snapshot) {
                          if (snapshot.data?['checkoutEnabled'] != true) {
                            return const SizedBox.shrink();
                          }
                          return Padding(
                            padding: const EdgeInsets.only(top: 10),
                            child: SizedBox(
                              width: double.infinity,
                              child: OutlinedButton.icon(
                                onPressed: () => app.signedIn
                                    ? context.push('/checkout/${item.id}')
                                    : context.push('/sign-in'),
                                icon: const Icon(Icons.shopping_bag_outlined),
                                label: Text(
                                  app.t(
                                    'Comprar com proteção',
                                    'Buy with protection',
                                  ),
                                ),
                              ),
                            ),
                          );
                        },
                      ),
                      if (item.negotiable && item.price > 0) ...[
                        const SizedBox(height: 24),
                        SectionHeading(
                          app.t('Fazer uma oferta', 'Make an offer'),
                        ),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [0.95, 0.90, 0.85].map((rate) {
                            final amount = (item.price * rate).floorToDouble();
                            return ActionChip(
                              label: Text(
                                money(
                                  amount,
                                  currency: currencyFor(item.countryCode),
                                ),
                              ),
                              onPressed: sending
                                  ? null
                                  : () => message(item, amount: amount),
                            );
                          }).toList(),
                        ),
                        const SizedBox(height: 12),
                        Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: _price,
                                keyboardType:
                                    const TextInputType.numberWithOptions(
                                      decimal: true,
                                    ),
                                decoration: InputDecoration(
                                  labelText: app.t(
                                    'Sua oferta (${currencyFor(item.countryCode)})',
                                    'Your offer (${currencyFor(item.countryCode)})',
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            FilledButton(
                              onPressed: sending
                                  ? null
                                  : () => customOffer(item),
                              child: Text(app.t('Enviar', 'Send')),
                            ),
                          ],
                        ),
                      ],
                      TextButton.icon(
                        onPressed: () =>
                            context.push('/report/listing/${item.id}'),
                        icon: const Icon(Icons.flag_outlined),
                        label: Text(
                          app.t('Denunciar anúncio', 'Report listing'),
                        ),
                      ),
                      const SizedBox(height: 25),
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Row(
                            children: [
                              const Icon(
                                Icons.shield_outlined,
                                color: electric,
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Text(
                                  app.t(
                                    'Verifique o produto antes de pagar. Nunca compartilhe '
                                        'senhas ou códigos de verificação.',
                                    'Inspect the item before paying. Never share passwords '
                                        'or verification codes.',
                                  ),
                                  style: const TextStyle(fontSize: 12),
                                ),
                              ),
                            ],
                          ),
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
    );
  }
}
