import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../core/marketlift_state.dart';
import '../core/listing_translation.dart';
import 'listing_translation_view.dart';
import '../models/market_models.dart';

// Website brand tokens from src/app/globals.css (marketlift.com.br).
const ink950 = Color(0xFF02122F);
const ink900 = Color(0xFF071B3B);
const brand = Color(0xFF0B63F6);
const brandSoft = Color(0xFF579AFF);
const lift = Color(0xFFFF8800);
const paper = Color(0xFFF8FAFC);
const line = Color(0xFFDBE3EE);
const muted = Color(0xFF64748B);
const mutedDark = Color(0xFFA8B7CB);

// Existing call sites keep these names.
const navy = ink950;
const electric = brand;
const accent = lift;
const ink = ink900;
const background = paper;

ThemeData marketliftTheme(Brightness brightness) {
  final dark = brightness == Brightness.dark;
  final scheme = ColorScheme.fromSeed(
    seedColor: brand,
    brightness: brightness,
    primary: dark ? brandSoft : brand,
    onPrimary: dark ? ink950 : Colors.white,
    secondary: lift,
    surface: dark ? ink900 : Colors.white,
  );
  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: dark ? ink950 : paper,
    textTheme: ThemeData(brightness: brightness).textTheme.apply(
      bodyColor: dark ? const Color(0xFFF8FAFC) : ink900,
      displayColor: dark ? const Color(0xFFF8FAFC) : ink900,
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: ink950,
      foregroundColor: Colors.white,
      scrolledUnderElevation: 0,
      elevation: 0,
    ),
    cardTheme: CardThemeData(
      color: dark ? ink900 : Colors.white,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: dark ? const Color(0xFF203B61) : line),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(48, 48),
        backgroundColor: brand,
        foregroundColor: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      isDense: true,
      fillColor: dark ? const Color(0xFF10284E) : Colors.white,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 15),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: BorderSide(color: dark ? const Color(0xFF203B61) : line),
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      height: 68,
      backgroundColor: dark ? ink900 : Colors.white,
      indicatorColor: dark ? const Color(0xFF0B2D61) : const Color(0xFFDBEAFF),
      labelTextStyle: WidgetStateProperty.resolveWith(
        (states) => TextStyle(
          fontSize: 11,
          fontWeight: states.contains(WidgetState.selected)
              ? FontWeight.w800
              : FontWeight.w600,
          color: states.contains(WidgetState.selected)
              ? (dark ? brandSoft : brand)
              : (dark ? mutedDark : muted),
        ),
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
      child: Image.asset(
        'assets/brand/wordmark.png',
        height: 26,
        fit: BoxFit.contain,
        filterQuality: FilterQuality.high,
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
              child: Icon(Icons.image_outlined, color: muted, size: 32),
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
                      Positioned(
                        left: 8,
                        top: 8,
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 6,
                            vertical: 3,
                          ),
                          decoration: BoxDecoration(
                            color: const Color(0xFFFEF3C7),
                            borderRadius: BorderRadius.circular(6),
                          ),
                          child: Text(
                            state.t('Destaque', 'Featured'),
                            style: const TextStyle(
                              color: Color(0xFF78350F),
                              fontSize: 10,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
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
                      style: TextStyle(
                        fontSize: 11,
                        color: Theme.of(context).brightness == Brightness.dark
                            ? mutedDark
                            : muted,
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
        Icon(icon, size: 52, color: muted),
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
