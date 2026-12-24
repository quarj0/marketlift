import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/listing_translation.dart';
import '../core/marketlift_state.dart';
import '../models/market_models.dart';

class ListingText {
  const ListingText({
    required this.title,
    required this.description,
    required this.available,
    required this.original,
    required this.toggle,
  });
  final String title, description;
  final bool available, original;
  final VoidCallback toggle;
}

class ListingTranslationView extends StatefulWidget {
  const ListingTranslationView({
    required this.item,
    required this.mode,
    required this.publicSurface,
    required this.builder,
    super.key,
  });
  final MarketListing item;
  final TranslationMode mode;
  final bool publicSurface;
  final Widget Function(BuildContext context, ListingText text) builder;

  @override
  State<ListingTranslationView> createState() => _ListingTranslationViewState();
}

class _ListingTranslationViewState extends State<ListingTranslationView> {
  String? _key;
  ListingTranslation? _entry;
  bool _original = false;
  int _generation = 0;
  Timer? _retry;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _sync(context.watch<MarketliftState>());
  }

  @override
  void didUpdateWidget(covariant ListingTranslationView oldWidget) {
    super.didUpdateWidget(oldWidget);
    _sync(context.read<MarketliftState>());
  }

  void _sync(MarketliftState app) {
    final locale = app.portuguese ? 'pt-BR' : 'en';
    final key = widget.publicSurface
        ? ListingTranslationClient.keyFor(widget.item, locale, widget.mode)
        : null;
    if (key == _key) return;
    _key = key;
    _generation++;
    _retry?.cancel();
    _entry = null;
    _original = false;
    if (key != null)
      unawaited(_load(app, locale, widget.item, widget.mode, _generation, 0));
  }

  Future<void> _load(
    MarketliftState app,
    String locale,
    MarketListing item,
    TranslationMode mode,
    int generation,
    int attempt,
  ) async {
    final entry = await app.repository.translations.lookup(item, locale, mode);
    if (!mounted || generation != _generation) return;
    setState(() => _entry = entry);
    if (entry?.pending == true && attempt < 3) {
      _retry = Timer(const Duration(seconds: 4), () {
        if (mounted && generation == _generation) {
          unawaited(_load(app, locale, item, mode, generation, attempt + 1));
        }
      });
    }
  }

  @override
  void dispose() {
    _generation++;
    _retry?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final item = widget.item;
    final title = _entry?.title ?? item.title;
    final description = _entry?.description ?? item.description;
    final available =
        title != item.title ||
        (widget.mode == TranslationMode.detail &&
            description != item.description);
    return widget.builder(
      context,
      ListingText(
        title: available && !_original ? title : item.title,
        description: available && !_original ? description : item.description,
        available: available,
        original: _original,
        toggle: () => setState(() => _original = !_original),
      ),
    );
  }
}
