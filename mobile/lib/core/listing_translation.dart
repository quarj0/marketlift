import 'dart:async';

import '../models/market_models.dart';
import 'marketlift_api.dart';

enum TranslationMode { summary, detail }

class ListingTranslation {
  const ListingTranslation({
    this.title,
    this.description,
    this.pending = false,
  });
  final String? title;
  final String? description;
  final bool pending;
}

class _Request {
  _Request(
    this.key,
    this.id,
    this.revision,
    this.locale,
    this.mode,
    this.market,
  );
  final String key, id, revision, locale, market;
  final TranslationMode mode;
  final completer = Completer<ListingTranslation?>();
}

class _Cached {
  const _Cached(this.entry, this.expiresAt);
  final ListingTranslation? entry;
  final DateTime expiresAt;
}

/// Bounded public translation cache. Authoritative revisions are mandatory:
/// REST summaries do not contain full source data, so never hash those locally.
/// Original text remains usable if the provider is disabled or unavailable.
class ListingTranslationClient {
  ListingTranslationClient(this.api);
  final MarketliftApi api;
  static final _uuid = RegExp(
    r'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$',
  );
  static final _revision = RegExp(r'^[0-9a-f]{64}$');
  static const _maxPending = 120, _maxRunning = 2, _maxCache = 256;

  final Map<String, _Request> _pending = {};
  final Map<String, _Cached> _cache = {};
  final List<_Request> _queued = [];
  Timer? _timer;
  int _running = 0;

  static String? keyFor(
    MarketListing item,
    String locale,
    TranslationMode mode,
  ) {
    if (!item.translationPublic ||
        !_uuid.hasMatch(item.id) ||
        !_revision.hasMatch(item.translationRevision) ||
        !['pt-BR', 'en'].contains(locale) ||
        item.title.length > 1000 ||
        item.description.length > 24000)
      return null;
    return '${item.countryCode}:${item.id}:${item.translationRevision}:$locale:${mode.name}';
  }

  Future<ListingTranslation?> lookup(
    MarketListing item,
    String locale,
    TranslationMode mode,
  ) {
    final key = keyFor(item, locale, mode);
    if (key == null) return Future.value(null);
    final cached = _cache[key];
    if (cached != null && cached.expiresAt.isAfter(DateTime.now())) {
      return Future.value(cached.entry);
    }
    if (_pending.containsKey(key)) return _pending[key]!.completer.future;
    if (_pending.length >= _maxPending) return Future.value(null);
    final request = _Request(
      key,
      item.id,
      item.translationRevision,
      locale,
      mode,
      item.countryCode,
    );
    _pending[key] = request;
    _queued.add(request);
    _timer ??= Timer(const Duration(milliseconds: 40), () {
      _timer = null;
      _pump();
    });
    return request.completer.future;
  }

  void _pump() {
    while (_running < _maxRunning && _queued.isNotEmpty) {
      final first = _queued.first;
      final limit = first.mode == TranslationMode.summary ? 20 : 1;
      final batch = _queued
          .where(
            (item) =>
                item.locale == first.locale &&
                item.mode == first.mode &&
                item.market == first.market,
          )
          .take(limit)
          .toList();
      _queued.removeWhere(batch.contains);
      _running++;
      unawaited(
        _fetch(batch).whenComplete(() {
          _running--;
          _pump();
        }),
      );
    }
  }

  String? _text(Object? value, int limit) =>
      value is String && value.trim().isNotEmpty && value.length <= limit
      ? value
      : null;

  Future<void> _fetch(List<_Request> batch) async {
    List<Map<String, dynamic>> rows = [];
    try {
      final payload = await api.listingTranslations(
        batch.map((r) => r.id).toSet().toList(),
        batch.first.locale,
        batch.first.mode.name,
      );
      final raw = payload['translations'];
      if (raw is List && raw.length <= 20) rows = listOfObjects(raw);
    } catch (_) {
      // Provider outage, unsupported deployment or throttling never hides listings.
    }
    for (final request in batch) {
      final matches = rows
          .where(
            (row) =>
                row['listingId'] == request.id &&
                row['sourceRevision'] == request.revision &&
                row['targetLocale'] == request.locale,
          )
          .toList();
      ListingTranslation? entry;
      if (matches.length == 1) {
        final row = matches.single;
        final title = _text(row['title'], 1000);
        final description = _text(
          row['description'],
          request.mode == TranslationMode.detail ? 24000 : 500,
        );
        final pending = row['pending'] == true;
        if (title != null || description != null || pending) {
          entry = ListingTranslation(
            title: title,
            description: description,
            pending: pending,
          );
        }
      }
      _cache.remove(request.key);
      if (_cache.length >= _maxCache) _cache.remove(_cache.keys.first);
      _cache[request.key] = _Cached(
        entry,
        DateTime.now().add(
          entry?.pending == true
              ? const Duration(seconds: 3)
              : entry == null
              ? const Duration(minutes: 1)
              : const Duration(minutes: 5),
        ),
      );
      _pending.remove(request.key);
      request.completer.complete(entry);
    }
  }
}
