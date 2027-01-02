import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../core/marketlift_state.dart';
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
      body: AsyncPanel<MarketListing?>(
        future: _future!,
        builder: (context, item) {
          if (item == null) {
            return Scaffold(
              appBar: AppBar(),
              body: emptyState(
                context,
                Icons.search_off_rounded,
                app.t('Anúncio indisponível', 'Listing unavailable'),
                app.t(
                  'Este anúncio não está mais disponível.',
                  'This listing is no longer available.',
                ),
              ),
            );
          }
          _commerce ??= app.repository.listingCommerce(item.id);
          final count = item.images.isEmpty ? 1 : item.images.length;
          return Column(
            children: [
              Expanded(
                child: ListView(
                  padding: EdgeInsets.zero,
                  children: [
                    _gallery(context, item, count),
                    Padding(
                      padding: const EdgeInsets.fromLTRB(20, 20, 20, 24),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            item.price > 0
                                ? item.formattedPrice
                                : app.t('A combinar', 'Contact seller'),
                            style: TextStyle(
                              fontSize: 30,
                              fontWeight: FontWeight.w800,
                              letterSpacing: -1,
                              color: context.brand,
                            ),
                          ),
                          const SizedBox(height: 6),
                          Text(
                            item.title,
                            style: const TextStyle(
                              fontSize: 20,
                              fontWeight: FontWeight.w700,
                              height: 1.25,
                              letterSpacing: -0.3,
                            ),
                          ),
                          const SizedBox(height: 12),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              if (item.negotiable)
                                StatusPill(
                                  app.t('Aceita propostas', 'Negotiable'),
                                  tone: PillTone.brand,
                                ),
                              if (item.condition.isNotEmpty)
                                StatusPill(item.condition),
                              StatusPill(
                                '${item.views} ${app.t('visualizações', 'views')}',
                              ),
                            ],
                          ),
                          const SizedBox(height: 12),
                          Row(
                            children: [
                              Icon(
                                Icons.place_outlined,
                                size: 18,
                                color: context.muted,
                              ),
                              const SizedBox(width: 6),
                              Expanded(
                                child: Text(
                                  item.location,
                                  style: TextStyle(color: context.muted),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 24),
                          _sellerCard(context, app, item),
                          const SizedBox(height: 28),
                          SectionHeading(app.t('Descrição', 'Description')),
                          Text(
                            item.description,
                            style: const TextStyle(fontSize: 15, height: 1.6),
                          ),
                          if (item.attributes.isNotEmpty) ...[
                            const SizedBox(height: 28),
                            SectionHeading(
                              app.t('Especificações', 'Specifications'),
                            ),
                            Panel(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 16,
                                vertical: 6,
                              ),
                              child: Column(
                                children: [
                                  for (final (i, entry)
                                      in item.attributes.entries.indexed) ...[
                                    if (i > 0) const Divider(),
                                    Padding(
                                      padding: const EdgeInsets.symmetric(
                                        vertical: 12,
                                      ),
                                      child: Row(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Expanded(
                                            child: Text(
                                              _label(entry.key),
                                              style: TextStyle(
                                                color: context.muted,
                                                fontSize: 13,
                                              ),
                                            ),
                                          ),
                                          Expanded(
                                            child: Text(
                                              textOf(entry.value),
                                              textAlign: TextAlign.end,
                                              style: const TextStyle(
                                                fontWeight: FontWeight.w700,
                                                fontSize: 14,
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                          ],
                          if (item.negotiable && item.price > 0) ...[
                            const SizedBox(height: 28),
                            SectionHeading(
                              app.t('Fazer uma oferta', 'Make an offer'),
                            ),
                            Row(
                              children: [
                                for (final rate in [0.95, 0.90, 0.85])
                                  Expanded(
                                    child: Padding(
                                      padding: EdgeInsets.only(
                                        right: rate == 0.85 ? 0 : 8,
                                      ),
                                      child: _OfferChip(
                                        amount: (item.price * rate)
                                            .floorToDouble(),
                                        percent: ((1 - rate) * 100).round(),
                                        onTap: sending
                                            ? null
                                            : () => message(
                                                item,
                                                amount: (item.price * rate)
                                                    .floorToDouble(),
                                              ),
                                      ),
                                    ),
                                  ),
                              ],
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
                                        'Sua oferta (R\$)',
                                        'Your offer (R\$)',
                                      ),
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 10),
                                FilledButton(
                                  onPressed: sending
                                      ? null
                                      : () => customOffer(item),
                                  child: Text(app.t('Enviar', 'Send')),
                                ),
                              ],
                            ),
                          ],
                          const SizedBox(height: 28),
                          Panel(
                            color: context.tint,
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Icon(
                                  Icons.shield_outlined,
                                  color: context.brand,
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
                                    style: const TextStyle(
                                      fontSize: 13,
                                      height: 1.5,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              BottomActionBar(
                child: FutureBuilder<Map<String, dynamic>>(
                  future: _commerce,
                  builder: (context, snapshot) {
                    final canBuy = snapshot.data?['checkoutEnabled'] == true;
                    return Row(
                      children: [
                        Expanded(
                          child: canBuy
                              ? OutlinedButton.icon(
                                  onPressed: sending
                                      ? null
                                      : () => message(item),
                                  icon: const Icon(Icons.chat_bubble_outline),
                                  label: Text(app.t('Mensagem', 'Message')),
                                )
                              : FilledButton.icon(
                                  onPressed: sending
                                      ? null
                                      : () => message(item),
                                  icon: const Icon(Icons.chat_bubble_outline),
                                  label: Text(
                                    app.t('Enviar mensagem', 'Message seller'),
                                  ),
                                ),
                        ),
                        if (canBuy) ...[
                          const SizedBox(width: 10),
                          Expanded(
                            child: FilledButton.icon(
                              onPressed: () => app.signedIn
                                  ? context.push('/checkout/${item.id}')
                                  : context.push('/sign-in'),
                              icon: const Icon(Icons.shield_outlined),
                              label: Text(app.t('Comprar', 'Buy protected')),
                            ),
                          ),
                        ],
                      ],
                    );
                  },
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  String _label(String key) {
    final text = key.replaceAll('_', ' ');
    return text.isEmpty ? text : text[0].toUpperCase() + text.substring(1);
  }

  Widget _gallery(BuildContext context, MarketListing item, int count) {
    Widget circle(IconData icon, VoidCallback onTap, String tooltip) => Tooltip(
      message: tooltip,
      child: Material(
        color: context.colors.surface.withValues(alpha: 0.94),
        shape: const CircleBorder(),
        elevation: 1.5,
        shadowColor: Colors.black38,
        child: InkWell(
          customBorder: const CircleBorder(),
          onTap: onTap,
          child: SizedBox(width: 42, height: 42, child: Icon(icon, size: 22)),
        ),
      ),
    );
    return AspectRatio(
      aspectRatio: 1.1,
      child: Stack(
        fit: StackFit.expand,
        children: [
          PageView.builder(
            itemCount: count,
            onPageChanged: (index) => setState(() => photo = index),
            itemBuilder: (_, index) => ListingPhoto(
              item.images.isEmpty ? '' : item.images[index],
              radius: 0,
            ),
          ),
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            child: SafeArea(
              bottom: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
                child: Row(
                  children: [
                    circle(Icons.arrow_back_rounded, () {
                      if (context.canPop()) {
                        context.pop();
                      } else {
                        context.go('/');
                      }
                    }, 'Back'),
                    const Spacer(),
                    SaveButton(item, size: 42),
                  ],
                ),
              ),
            ),
          ),
          if (count > 1)
            Positioned(
              bottom: 14,
              left: 0,
              right: 0,
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  for (var i = 0; i < count; i++)
                    AnimatedContainer(
                      duration: const Duration(milliseconds: 180),
                      margin: const EdgeInsets.symmetric(horizontal: 3),
                      width: i == photo ? 20 : 7,
                      height: 7,
                      decoration: BoxDecoration(
                        color: i == photo
                            ? Colors.white
                            : Colors.white.withValues(alpha: 0.55),
                        borderRadius: BorderRadius.circular(99),
                      ),
                    ),
                ],
              ),
            ),
        ],
      ),
    );
  }

  Widget _sellerCard(
    BuildContext context,
    MarketliftState app,
    MarketListing item,
  ) => Panel(
    child: Row(
      children: [
        CircleAvatar(
          radius: 24,
          backgroundColor: context.tint,
          child: Text(
            item.sellerName.isEmpty ? '?' : item.sellerName[0].toUpperCase(),
            style: TextStyle(
              color: context.brand,
              fontWeight: FontWeight.w800,
              fontSize: 18,
            ),
          ),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                item.sellerName,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontWeight: FontWeight.w700,
                  fontSize: 16,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                app.t('Vendedor', 'Seller'),
                style: TextStyle(color: context.muted, fontSize: 13),
              ),
            ],
          ),
        ),
        Icon(Icons.storefront_outlined, color: context.muted),
      ],
    ),
  );
}

class _OfferChip extends StatelessWidget {
  const _OfferChip({
    required this.amount,
    required this.percent,
    required this.onTap,
  });
  final double amount;
  final int percent;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => Material(
    color: context.colors.surface,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(14),
      side: BorderSide(color: context.line),
    ),
    child: InkWell(
      customBorder: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
      ),
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Column(
          children: [
            FittedBox(
              child: Text(
                money(amount),
                style: const TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 14,
                ),
              ),
            ),
            const SizedBox(height: 2),
            Text(
              '-$percent%',
              style: const TextStyle(
                fontSize: 12,
                color: accent,
                fontWeight: FontWeight.w700,
              ),
            ),
          ],
        ),
      ),
    ),
  );
}
