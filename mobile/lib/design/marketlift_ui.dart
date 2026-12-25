import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../core/marketlift_state.dart';
import '../core/listing_translation.dart';
import 'listing_translation_view.dart';
import '../models/market_models.dart';

const navy = Color(0xFF10203D);
const electric = Color(0xFF1265EF);
const accent = Color(0xFFFF9200);
const ink = Color(0xFF17253B);
const background = Color(0xFFF5F7FA);

ThemeData marketliftTheme(Brightness brightness) {
  final dark = brightness == Brightness.dark;
  final scheme = ColorScheme.fromSeed(
    seedColor: electric,
    brightness: brightness,
    primary: dark ? const Color(0xFF9AB9FF) : electric,
    secondary: accent,
  );
  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: dark ? const Color(0xFF0C1423) : background,
    textTheme: ThemeData(brightness: brightness).textTheme.apply(
      bodyColor: dark ? Colors.white : ink,
      displayColor: dark ? Colors.white : ink,
    ),
    appBarTheme: AppBarTheme(
      backgroundColor: dark ? const Color(0xFF0C1423) : navy,
      foregroundColor: Colors.white,
      scrolledUnderElevation: 0,
    ),
    cardTheme: CardThemeData(
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: BorderSide(
          color: dark ? Colors.white24 : const Color(0xFFE1E7F0),
        ),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(48, 48),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      isDense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 15),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
    ),
    navigationBarTheme: NavigationBarThemeData(
      height: 70,
      labelTextStyle: WidgetStateProperty.all(
        const TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
      ),
    ),
  );
}

class Brand extends StatelessWidget {
  const Brand({super.key});
  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Marketlift',
    image: true,
    child: ExcludeSemantics(
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 32,
            height: 32,
            decoration: BoxDecoration(
              color: const Color(0xFF1F3664),
              borderRadius: BorderRadius.circular(8),
            ),
            child: const Icon(Icons.trending_up_rounded, color: accent),
          ),
          const SizedBox(width: 7),
          const Text(
            'market',
            style: TextStyle(
              color: Colors.white,
              fontSize: 21,
              fontWeight: FontWeight.w800,
            ),
          ),
          const Text(
            'lift',
            style: TextStyle(
              color: accent,
              fontSize: 21,
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    ),
  );
}

class SectionHeading extends StatelessWidget {
  const SectionHeading(this.title, {super.key, this.action, this.onTap});
  final String title;
  final String? action;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: Row(
      children: [
        Expanded(
          child: Text(
            title,
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
          ),
        ),
        if (action != null) TextButton(onPressed: onTap, child: Text(action!)),
      ],
    ),
  );
}

class ListingPhoto extends StatelessWidget {
  const ListingPhoto(this.url, {super.key, this.radius = 12});
  final String url;
  final double radius;
  @override
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: BorderRadius.circular(radius),
    child: url.isEmpty
        ? const ColoredBox(
            color: Color(0xFFE8EDF5),
            child: Center(
              child: Icon(
                Icons.image_outlined,
                color: Colors.blueGrey,
                size: 32,
              ),
            ),
          )
        : CachedNetworkImage(
            imageUrl: url,
            fit: BoxFit.cover,
            placeholder: (_, _) => const ColoredBox(
              color: Color(0xFFE8EDF5),
              child: Center(child: CircularProgressIndicator(strokeWidth: 2)),
            ),
            errorWidget: (_, _, _) =>
                const Center(child: Icon(Icons.broken_image_outlined)),
          ),
  );
}

class ListingTile extends StatelessWidget {
  const ListingTile(this.item, {super.key, this.publicTranslation = false});
  final MarketListing item;
  final bool publicTranslation;
  @override
  Widget build(BuildContext context) {
    final state = context.watch<MarketliftState>();
    final saved = state.savedIds.contains(item.id);
    return ListingTranslationView(
      item: item,
      mode: TranslationMode.summary,
      publicSurface: publicTranslation,
      builder: (context, translation) => Card(
        margin: EdgeInsets.zero,
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () =>
              context.push('/listing/${Uri.encodeComponent(item.slug)}'),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    ListingPhoto(item.image, radius: 0),
                    if (item.featured)
                      const Positioned(
                        left: 7,
                        top: 7,
                        child: Badge(
                          label: Text('Featured'),
                          child: SizedBox.shrink(),
                        ),
                      ),
                    Positioned(
                      top: 1,
                      right: 1,
                      child: IconButton.filledTonal(
                        tooltip: saved
                            ? state.t('Remover dos salvos', 'Remove from saved')
                            : state.t('Salvar anúncio', 'Save listing'),
                        icon: Icon(
                          saved
                              ? Icons.favorite_rounded
                              : Icons.favorite_border,
                        ),
                        color: saved ? Colors.redAccent : null,
                        onPressed: () async {
                          if (!state.signedIn) {
                            context.push('/sign-in');
                            return;
                          }
                          try {
                            await state.toggleSave(item);
                          } catch (error) {
                            if (context.mounted) showError(context, error);
                          }
                        },
                      ),
                    ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(10),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.formattedPrice,
                      maxLines: 1,
                      style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      translation.title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    if (translation.available)
                      Tooltip(
                        message: translation.original
                            ? state.t('Ver tradução', 'Show translation')
                            : state.t('Ver original', 'Show original'),
                        child: InkWell(
                          onTap: translation.toggle,
                          child: Padding(
                            padding: const EdgeInsets.symmetric(vertical: 6),
                            child: Text(
                              translation.original
                                  ? state.t('Ver tradução', 'Show translation')
                                  : state.t(
                                      'Traduzido · original',
                                      'Translated · original',
                                    ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 11,
                                color: Theme.of(context).colorScheme.primary,
                              ),
                            ),
                          ),
                        ),
                      ),
                    const SizedBox(height: 6),
                    Text(
                      item.location,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 11,
                        color: Colors.blueGrey,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class ListingGrid extends StatelessWidget {
  const ListingGrid(
    this.items, {
    super.key,
    this.scrollable = false,
    this.publicTranslation = false,
  });
  final List<MarketListing> items;
  final bool scrollable;
  final bool publicTranslation;
  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, size) {
      final columns = size.maxWidth >= 920
          ? 4
          : size.maxWidth >= 620
          ? 3
          : 2;
      return GridView.builder(
        shrinkWrap: !scrollable,
        physics: scrollable ? null : const NeverScrollableScrollPhysics(),
        itemCount: items.length,
        gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: columns,
          mainAxisSpacing: 10,
          crossAxisSpacing: 10,
          childAspectRatio: size.maxWidth < 420 ? 0.68 : 0.78,
        ),
        itemBuilder: (_, index) =>
            ListingTile(items[index], publicTranslation: publicTranslation),
      );
    },
  );
}

class AsyncPanel<T> extends StatelessWidget {
  const AsyncPanel({required this.future, required this.builder, super.key});
  final Future<T> future;
  final Widget Function(BuildContext, T) builder;
  @override
  Widget build(BuildContext context) => FutureBuilder<T>(
    future: future,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const Center(
          child: Padding(
            padding: EdgeInsets.all(36),
            child: CircularProgressIndicator.adaptive(),
          ),
        );
      }
      if (snapshot.hasError) {
        return Center(
          child: Padding(
            padding: const EdgeInsets.all(18),
            child: Text(snapshot.error.toString(), textAlign: TextAlign.center),
          ),
        );
      }
      return builder(context, snapshot.data as T);
    },
  );
}

void showError(BuildContext context, Object error) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(
      SnackBar(
        content: Text(error.toString()),
        behavior: SnackBarBehavior.floating,
      ),
    );
}

Widget emptyState(
  BuildContext context,
  IconData icon,
  String title,
  String description,
) => Center(
  child: Padding(
    padding: const EdgeInsets.all(32),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 52, color: Colors.blueGrey),
        const SizedBox(height: 12),
        Text(
          title,
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 8),
        Text(description, textAlign: TextAlign.center),
      ],
    ),
  ),
);
