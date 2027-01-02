import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import '../core/category_photos.dart';
import '../core/marketlift_media.dart';
import '../core/marketlift_state.dart';
import '../models/market_models.dart';

// Brand tokens — mirror the web app's blue / navy / orange "lift" system.
const navy = Color(0xFF071B3B);
const deepNavy = Color(0xFF02122F);
const electric = Color(0xFF0B63F6);
const electricDark = Color(0xFF0A3E9D);
const accent = Color(0xFFFF8800);
const ink = Color(0xFF071B3B);
const background = Color(0xFFF8FAFC);

const _darkBackground = Color(0xFF02122F);
const _darkSurface = Color(0xFF071B3B);
const _darkRaised = Color(0xFF10284E);
const _darkLine = Color(0xFF203B61);
const _lightLine = Color(0xFFDBE3EE);

extension MarketliftContext on BuildContext {
  ColorScheme get colors => Theme.of(this).colorScheme;
  bool get isDark => Theme.of(this).brightness == Brightness.dark;
  Color get muted => isDark ? const Color(0xFFA8B7CB) : const Color(0xFF64748B);
  Color get line => isDark ? _darkLine : _lightLine;
  Color get tint => isDark ? const Color(0xFF0B2D61) : const Color(0xFFEEF6FF);
  Color get brand => isDark ? const Color(0xFF579AFF) : electric;
  Color get raised => isDark ? _darkRaised : const Color(0xFFF1F5F9);
}

ThemeData marketliftTheme(Brightness brightness) {
  final dark = brightness == Brightness.dark;
  final scheme = ColorScheme.fromSeed(
    seedColor: electric,
    brightness: brightness,
    primary: dark ? const Color(0xFF579AFF) : electric,
    onPrimary: dark ? deepNavy : Colors.white,
    secondary: accent,
    onSecondary: deepNavy,
    surface: dark ? _darkSurface : Colors.white,
    onSurface: dark ? const Color(0xFFF8FAFC) : ink,
    error: dark ? const Color(0xFFEF4444) : const Color(0xFFDC2626),
  );
  final line = dark ? _darkLine : _lightLine;
  final base = ThemeData(brightness: brightness).textTheme.apply(
    bodyColor: scheme.onSurface,
    displayColor: scheme.onSurface,
  );
  OutlineInputBorder border(Color color, [double width = 1]) =>
      OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: color, width: width),
      );
  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: dark ? _darkBackground : background,
    canvasColor: scheme.surface,
    dividerColor: line,
    textTheme: base.copyWith(
      headlineSmall: base.headlineSmall?.copyWith(
        fontWeight: FontWeight.w800,
        letterSpacing: -0.4,
      ),
      titleLarge: base.titleLarge?.copyWith(
        fontWeight: FontWeight.w800,
        letterSpacing: -0.3,
      ),
      titleMedium: base.titleMedium?.copyWith(fontWeight: FontWeight.w700),
    ),
    appBarTheme: AppBarTheme(
      backgroundColor: dark ? _darkBackground : background,
      foregroundColor: scheme.onSurface,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(
        color: scheme.onSurface,
        fontSize: 18,
        fontWeight: FontWeight.w800,
        letterSpacing: -0.2,
      ),
    ),
    cardTheme: CardThemeData(
      elevation: 0,
      margin: EdgeInsets.zero,
      color: scheme.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: BorderSide(color: line),
      ),
    ),
    dividerTheme: DividerThemeData(color: line, space: 1, thickness: 1),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(48, 52),
        textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(48, 52),
        side: BorderSide(color: line),
        foregroundColor: scheme.onSurface,
        textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        textStyle: const TextStyle(fontWeight: FontWeight.w700),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: dark ? _darkSurface : Colors.white,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      border: border(line),
      enabledBorder: border(line),
      focusedBorder: border(scheme.primary, 1.6),
      errorBorder: border(scheme.error),
      focusedErrorBorder: border(scheme.error, 1.6),
      floatingLabelStyle: TextStyle(
        color: scheme.primary,
        fontWeight: FontWeight.w600,
      ),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: dark ? _darkSurface : Colors.white,
      selectedColor: dark ? const Color(0xFF0B2D61) : const Color(0xFFDBEAFF),
      side: BorderSide(color: line),
      showCheckmark: false,
      labelStyle: TextStyle(
        color: scheme.onSurface,
        fontWeight: FontWeight.w600,
        fontSize: 13,
      ),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
    ),
    navigationBarTheme: NavigationBarThemeData(
      height: 66,
      backgroundColor: scheme.surface,
      surfaceTintColor: Colors.transparent,
      indicatorColor: dark ? const Color(0xFF0B2D61) : const Color(0xFFDBEAFF),
      labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
      labelTextStyle: WidgetStateProperty.resolveWith(
        (states) => TextStyle(
          fontSize: 11,
          fontWeight: states.contains(WidgetState.selected)
              ? FontWeight.w800
              : FontWeight.w600,
        ),
      ),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: dark ? _darkRaised : navy,
      contentTextStyle: const TextStyle(color: Colors.white),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: scheme.surface,
      surfaceTintColor: Colors.transparent,
      showDragHandle: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: scheme.surface,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(22)),
    ),
    switchTheme: SwitchThemeData(
      thumbColor: WidgetStateProperty.resolveWith(
        (s) => s.contains(WidgetState.selected) ? Colors.white : null,
      ),
      trackColor: WidgetStateProperty.resolveWith(
        (s) => s.contains(WidgetState.selected) ? scheme.primary : null,
      ),
    ),
  );
}

/// Logo mark + wordmark. The orange "lift" echoes the web header.
class Brand extends StatelessWidget {
  const Brand({super.key, this.size = 20});
  final double size;
  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Marketlift',
    image: true,
    child: ExcludeSemantics(
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: size + 12,
            height: size + 12,
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [Color(0xFF2578FF), electricDark],
              ),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(
              Icons.trending_up_rounded,
              color: const Color(0xFFFFA51F),
              size: size,
            ),
          ),
          const SizedBox(width: 8),
          Text(
            'market',
            style: TextStyle(
              color: context.colors.onSurface,
              fontSize: size + 1,
              fontWeight: FontWeight.w800,
              letterSpacing: -0.5,
            ),
          ),
          Text(
            'lift',
            style: TextStyle(
              color: accent,
              fontSize: size + 1,
              fontWeight: FontWeight.w800,
              letterSpacing: -0.5,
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
            style: const TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w800,
              letterSpacing: -0.3,
            ),
          ),
        ),
        if (action != null)
          GestureDetector(
            onTap: onTap,
            behavior: HitTestBehavior.opaque,
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Text(
                action!,
                style: TextStyle(
                  color: context.brand,
                  fontWeight: FontWeight.w700,
                  fontSize: 13,
                ),
              ),
            ),
          ),
      ],
    ),
  );
}

/// Large page title used at the top of tab screens (they own their header).
class PageHeader extends StatelessWidget {
  const PageHeader(this.title, {super.key, this.subtitle, this.trailing});
  final String title;
  final String? subtitle;
  final Widget? trailing;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(20, 12, 20, 14),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: const TextStyle(
                  fontSize: 28,
                  fontWeight: FontWeight.w800,
                  letterSpacing: -0.8,
                  height: 1.1,
                ),
              ),
              if (subtitle != null) ...[
                const SizedBox(height: 4),
                Text(
                  subtitle!,
                  style: TextStyle(color: context.muted, fontSize: 14),
                ),
              ],
            ],
          ),
        ),
        ?trailing,
      ],
    ),
  );
}

/// Bordered surface used for grouped content.
class Panel extends StatelessWidget {
  const Panel({
    required this.child,
    super.key,
    this.padding = const EdgeInsets.all(16),
    this.onTap,
    this.color,
  });
  final Widget child;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;
  final Color? color;
  @override
  Widget build(BuildContext context) => Material(
    color: color ?? context.colors.surface,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(18),
      side: BorderSide(color: context.line),
    ),
    clipBehavior: Clip.antiAlias,
    child: InkWell(
      onTap: onTap,
      child: Padding(padding: padding, child: child),
    ),
  );
}

class IconBadge extends StatelessWidget {
  const IconBadge(this.icon, {super.key, this.size = 44, this.orange = false});
  final IconData icon;
  final double size;
  final bool orange;
  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(
      color: orange
          ? (context.isDark ? const Color(0xFF3A2507) : const Color(0xFFFFEDC5))
          : context.tint,
      borderRadius: BorderRadius.circular(size * 0.32),
    ),
    child: Icon(
      icon,
      size: size * 0.5,
      color: orange ? accent : context.brand,
    ),
  );
}

enum PillTone { neutral, brand, success, warning, danger }

class StatusPill extends StatelessWidget {
  const StatusPill(this.label, {super.key, this.tone = PillTone.neutral});
  final String label;
  final PillTone tone;
  @override
  Widget build(BuildContext context) {
    final dark = context.isDark;
    final (bg, fg) = switch (tone) {
      PillTone.brand => (
        context.tint,
        context.brand,
      ),
      PillTone.success => (
        dark ? const Color(0xFF0F3B25) : const Color(0xFFD8F5E2),
        dark ? const Color(0xFF83D9A2) : const Color(0xFF166C3B),
      ),
      PillTone.warning => (
        dark ? const Color(0xFF3A2507) : const Color(0xFFFFEDC5),
        dark ? const Color(0xFFFFC247) : const Color(0xFFCC5100),
      ),
      PillTone.danger => (
        dark ? const Color(0xFF45161A) : const Color(0xFFFEE2E2),
        dark ? const Color(0xFFFCA5A5) : const Color(0xFFB91C1C),
      ),
      _ => (context.raised, context.muted),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: TextStyle(color: fg, fontSize: 11.5, fontWeight: FontWeight.w700),
      ),
    );
  }
}

PillTone toneForStatus(String status) => switch (status) {
  'published' || 'paid' || 'delivered' || 'completed' || 'verified' =>
    PillTone.success,
  'pending' || 'review' || 'paused' || 'draft' || 'shipped' ||
  'out_for_delivery' || 'processing' => PillTone.warning,
  'rejected' || 'cancelled' || 'failed' || 'expired' => PillTone.danger,
  _ => PillTone.neutral,
};

class ListingPhoto extends StatelessWidget {
  const ListingPhoto(this.url, {super.key, this.radius = 12});
  final String url;
  final double radius;
  @override
  Widget build(BuildContext context) {
    final resolved = resolveMarketliftMediaUrl(url);
    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: resolved.isEmpty
          ? ColoredBox(
              color: context.raised,
              child: Center(
                child: Icon(
                  Icons.image_outlined,
                  color: context.muted,
                  size: 30,
                ),
              ),
            )
          : CachedNetworkImage(
              imageUrl: resolved,
              fit: BoxFit.cover,
              placeholder: (_, _) => ColoredBox(color: context.raised),
              errorWidget: (_, _, _) => ColoredBox(
                color: context.raised,
                child: Center(
                  child: Icon(
                    Icons.broken_image_outlined,
                    color: context.muted,
                  ),
                ),
              ),
            ),
    );
  }
}

/// Category tile artwork from the website's catalog. Unknown categories keep
/// the app's icon fallback until artwork exists for them.
class CategoryArtwork extends StatelessWidget {
  const CategoryArtwork(
    this.id, {
    super.key,
    this.size = 36,
    this.radius = 10,
    this.fallbackIcon = Icons.category_outlined,
  });

  final String id;
  final double size;
  final double radius;
  final IconData fallbackIcon;

  @override
  Widget build(BuildContext context) {
    final fallback = Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: context.tint,
        borderRadius: BorderRadius.circular(radius),
      ),
      child: Icon(fallbackIcon, color: context.brand, size: size * 0.62),
    );
    final photo = categoryPhotoFor(id);
    if (photo == null) return fallback;
    return ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: ColoredBox(
        color: photo.background,
        child: SizedBox(
          width: size,
          height: size,
          child: CachedNetworkImage(
            imageUrl: photo.url,
            fit: photo.cover ? BoxFit.cover : BoxFit.contain,
            placeholder: (_, _) => const SizedBox.shrink(),
            errorWidget: (_, _, _) => fallback,
          ),
        ),
      ),
    );
  }
}

class SaveButton extends StatelessWidget {
  const SaveButton(this.item, {super.key, this.size = 36});
  final MarketListing item;
  final double size;
  @override
  Widget build(BuildContext context) {
    final state = context.watch<MarketliftState>();
    final saved = state.savedIds.contains(item.id);
    return Tooltip(
      message: saved
          ? state.t('Remover dos salvos', 'Remove from saved')
          : state.t('Salvar anúncio', 'Save listing'),
      child: Material(
        color: context.colors.surface.withValues(alpha: 0.94),
        shape: const CircleBorder(),
        elevation: 1.5,
        shadowColor: Colors.black38,
        child: InkWell(
          customBorder: const CircleBorder(),
          onTap: () async {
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
          child: SizedBox(
            width: size,
            height: size,
            child: Icon(
              saved ? Icons.favorite_rounded : Icons.favorite_border_rounded,
              size: size * 0.52,
              color: saved ? const Color(0xFFEF4444) : context.colors.onSurface,
            ),
          ),
        ),
      ),
    );
  }
}

class ListingTile extends StatelessWidget {
  const ListingTile(this.item, {super.key});
  final MarketListing item;
  @override
  Widget build(BuildContext context) {
    final state = context.watch<MarketliftState>();
    return Material(
      color: context.colors.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: BorderSide(color: context.line),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => context.push('/listing/${Uri.encodeComponent(item.slug)}'),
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
                          horizontal: 8,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: accent,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          state.t('Destaque', 'Featured'),
                          style: const TextStyle(
                            color: deepNavy,
                            fontSize: 10.5,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                    ),
                  Positioned(top: 6, right: 6, child: SaveButton(item)),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    item.price > 0
                        ? item.formattedPrice
                        : state.t('A combinar', 'Contact seller'),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 16.5,
                      fontWeight: FontWeight.w800,
                      letterSpacing: -0.3,
                      color: context.brand,
                    ),
                  ),
                  const SizedBox(height: 3),
                  Text(
                    item.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                  const SizedBox(height: 5),
                  Row(
                    children: [
                      Icon(Icons.place_outlined, size: 13, color: context.muted),
                      const SizedBox(width: 3),
                      Expanded(
                        child: Text(
                          item.location,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 11.5, color: context.muted),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class ListingGrid extends StatelessWidget {
  const ListingGrid(this.items, {super.key, this.scrollable = false});
  final List<MarketListing> items;
  final bool scrollable;
  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, size) {
      const gap = 12.0;
      final columns = size.maxWidth >= 920
          ? 4
          : size.maxWidth >= 620
          ? 3
          : 2;
      final width = (size.maxWidth - gap * (columns - 1)) / columns;
      return GridView.builder(
        shrinkWrap: !scrollable,
        physics: scrollable ? null : const NeverScrollableScrollPhysics(),
        padding: EdgeInsets.zero,
        itemCount: items.length,
        gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: columns,
          mainAxisSpacing: gap,
          crossAxisSpacing: gap,
          mainAxisExtent: width * 0.92 + 88,
        ),
        itemBuilder: (_, index) => ListingTile(items[index]),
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
        return emptyState(
          context,
          Icons.cloud_off_rounded,
          'Something went wrong',
          snapshot.error.toString(),
        );
      }
      return builder(context, snapshot.data as T);
    },
  );
}

void showError(BuildContext context, Object error) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(error.toString())));
}

void showNotice(BuildContext context, String message) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(message)));
}

Widget emptyState(
  BuildContext context,
  IconData icon,
  String title,
  String description, {
  Widget? action,
}) => Center(
  child: Padding(
    padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 40),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        IconBadge(icon, size: 72),
        const SizedBox(height: 18),
        Text(
          title,
          textAlign: TextAlign.center,
          style: const TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.w800,
            letterSpacing: -0.3,
          ),
        ),
        const SizedBox(height: 6),
        Text(
          description,
          textAlign: TextAlign.center,
          style: TextStyle(color: context.muted, height: 1.45),
        ),
        if (action != null) ...[const SizedBox(height: 20), action],
      ],
    ),
  ),
);

/// Shown wherever an account is needed.
class SignInPrompt extends StatelessWidget {
  const SignInPrompt({
    required this.icon,
    required this.title,
    required this.description,
    super.key,
  });
  final IconData icon;
  final String title;
  final String description;
  @override
  Widget build(BuildContext context) {
    final app = context.watch<MarketliftState>();
    return emptyState(
      context,
      icon,
      title,
      description,
      action: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          SizedBox(
            width: 240,
            child: FilledButton(
              onPressed: () => context.push('/sign-in'),
              child: Text(app.t('Entrar', 'Sign in')),
            ),
          ),
          TextButton(
            onPressed: () => context.push('/register'),
            child: Text(app.t('Criar uma conta', 'Create an account')),
          ),
        ],
      ),
    );
  }
}

/// Full-width bottom bar that keeps the primary action in thumb reach.
class BottomActionBar extends StatelessWidget {
  const BottomActionBar({required this.child, super.key});
  final Widget child;
  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: context.colors.surface,
      border: Border(top: BorderSide(color: context.line)),
    ),
    child: SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
        child: child,
      ),
    ),
  );
}

class FieldGap extends StatelessWidget {
  const FieldGap({super.key, this.height = 14});
  final double height;
  @override
  Widget build(BuildContext context) => SizedBox(height: height);
}

Future<bool> confirmDialog(
  BuildContext context, {
  required String title,
  required String message,
  required String confirm,
  String cancel = 'Cancel',
}) async {
  final result = await showDialog<bool>(
    context: context,
    builder: (dialog) => AlertDialog(
      title: Text(title),
      content: Text(message),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(dialog, false),
          child: Text(cancel),
        ),
        FilledButton(
          style: FilledButton.styleFrom(minimumSize: const Size(0, 44)),
          onPressed: () => Navigator.pop(dialog, true),
          child: Text(confirm),
        ),
      ],
    ),
  );
  return result == true;
}
