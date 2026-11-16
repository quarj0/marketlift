import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:web_socket_channel/io.dart';
import 'package:flutter/material.dart';

import '../data/marketlift_repository.dart';
import '../core/marketlift_api.dart';
import 'native_google_auth.dart';
import '../models/market_models.dart';

class MarketliftState extends ChangeNotifier {
  MarketliftState({
    MarketliftApi? api,
    GoogleIdentityProvider? googleIdentityProvider,
  }) : api = api ?? MarketliftApi() {
    repository = MarketliftRepository(this.api);
    nativeGoogle = NativeGoogleAuth(
      repository,
      googleIdentityProvider ?? AndroidGoogleIdentityProvider(),
    );
  }

  final MarketliftApi api;
  late final MarketliftRepository repository;
  late final NativeGoogleAuth nativeGoogle;
  MarketUser? account;
  bool ready = false;
  String language = 'pt';
  String get countryCode => repository.countryCode;
  String initialRoute = '/';
  List<Map<String, dynamic>> markets = [];
  Map<String, dynamic> get market => repository.market;

  Future<void> selectMarket(String code, {String initialLocation = '/'}) async {
    final selected = markets.firstWhere(
      (m) => textOf(m['countryCode']) == code,
    );
    await api.savePreference('market', code);
    initialRoute = initialLocation;
    repository.countryCode = code;
    repository.market = selected;
    notifyListeners();
  }

  final Set<String> savedIds = <String>{};
  final _events = StreamController<Map<String, dynamic>>.broadcast();
  Stream<Map<String, dynamic>> get events => _events.stream;
  IOWebSocketChannel? _socket;
  StreamSubscription<dynamic>? _subscription;
  Timer? _retry;
  int unreadNotifications = 0;
  int unreadMessages = 0;

  bool get signedIn => account != null;
  bool get portuguese => language == 'pt';

  String t(String pt, String en) => portuguese ? pt : en;

  Future<void> initialize() async {
    try {
      await api.initialize();
      final storedLanguage = await api.preference('language');
      if (storedLanguage == 'pt' || storedLanguage == 'en')
        language = storedLanguage!;
      try {
        final capabilities = await repository.capabilities();
        markets = listOfObjects(capabilities['enabledMarkets']);
        final preferred = await api.preference('market');
        final active = objectOf(capabilities['active']);
        final selected =
            markets.where((m) => m['countryCode'] == preferred).firstOrNull ??
            active;
        if (selected.isNotEmpty) {
          repository.countryCode = textOf(selected['countryCode'], 'BR');
          repository.market = selected;
        }
      } catch (_) {
        /* Previously configured Brazil browsing remains available offline. */
      }
      account = await repository.session();
      if (signedIn) {
        // Realtime and notification delivery must not depend on favorites.
        connectRealtime();
        try {
          await refreshSaved();
        } catch (_) {
          // A temporary saved-listing failure must not block sign-in/realtime.
        }
      }
    } catch (_) {
      // Guests can still browse when the network is unavailable.
    } finally {
      ready = true;
      notifyListeners();
    }
  }

  void connectRealtime() {
    if (!signedIn || _socket != null || api.cookieHeader.isEmpty) return;
    try {
      final socket = IOWebSocketChannel.connect(
        api.socketUrl,
        headers: api.socketHeaders,
        pingInterval: const Duration(seconds: 30),
      );
      _socket = socket;
      _subscription = socket.stream.listen(
        (value) {
          try {
            final raw = jsonDecode(value.toString());
            if (raw is! Map) return;
            final event = Map<String, dynamic>.from(raw);
            final data = event['data'];
            if (data is Map) {
              final payload = Map<String, dynamic>.from(data);
              final notifications = payload['unreadNotificationCount'];
              final messages = payload['unreadMessageCount'];
              if (notifications is num) {
                unreadNotifications = notifications.toInt();
              }
              if (messages is num) unreadMessages = messages.toInt();
              notifyListeners();
            }
            if (!_events.isClosed) _events.add(event);
          } catch (_) {}
        },
        onError: (_) => _reconnect(),
        onDone: _reconnect,
      );
    } catch (_) {
      _reconnect();
    }
  }

  void _reconnect() {
    _subscription?.cancel();
    _socket?.sink.close();
    _socket = null;
    _subscription = null;
    _retry?.cancel();
    if (signedIn) {
      _retry = Timer(const Duration(seconds: 6), connectRealtime);
    }
  }

  void _disconnect() {
    _retry?.cancel();
    _subscription?.cancel();
    _socket?.sink.close();
    _subscription = null;
    _socket = null;
    unreadNotifications = 0;
    unreadMessages = 0;
  }

  void setLanguage(String value) {
    if (value != 'pt' && value != 'en') return;
    language = value;
    unawaited(api.savePreference('language', value));
    if (signedIn)
      unawaited(
        repository
            .updateSettings({'language': value})
            .catchError((_) => <String, dynamic>{}),
      );
    notifyListeners();
  }

  Future<void> refreshSaved() async {
    if (!signedIn) {
      savedIds.clear();
      notifyListeners();
      return;
    }
    final userId = account?.id;
    final saved = await repository.saved();
    if (account?.id != userId) return;
    savedIds
      ..clear()
      ..addAll(saved.map((item) => item.id));
    notifyListeners();
  }

  bool authenticating = false;

  Future<T> _performSignIn<T>(Future<T> Function() action) async {
    if (authenticating) {
      throw MarketliftFailure('Sign-in is already in progress.');
    }
    authenticating = true;
    notifyListeners();
    try {
      return await action();
    } finally {
      authenticating = false;
      notifyListeners();
    }
  }

  Future<NativeGoogleResult> signInWithGoogle() => _performSignIn(() async {
    final result = await nativeGoogle.signIn();
    if (result.user != null) await verified(result.user!);
    return result;
  });

  Future<void> signIn(String identifier, String password) =>
      _performSignIn(() async {
        final next = await repository.signIn(identifier, password);
        _disconnect();
        savedIds.clear();
        account = next;
        notifyListeners();
        connectRealtime();
        try {
          await refreshSaved();
        } catch (_) {
          // Authentication succeeded even if saved listings fail to refresh.
        }
      });

  Future<void> verified(MarketUser value) async {
    if (account?.id != value.id) {
      _disconnect();
      savedIds.clear();
    }
    account = value;
    notifyListeners();
    connectRealtime();
    try {
      await refreshSaved();
    } catch (_) {}
  }

  Future<void> signOut() async {
    if (authenticating) {
      throw MarketliftFailure('Finish or cancel sign-in before signing out.');
    }
    _disconnect();
    try {
      await repository.signOut();
    } finally {
      // Logout must clear local identity even when the server is unreachable.
      account = null;
      savedIds.clear();
      try {
        await nativeGoogle.provider.signOut();
      } catch (_) {
        /* Local identity is still cleared if Google services are unavailable. */
      }
      notifyListeners();
    }
  }

  Future<void> toggleSave(MarketListing listing) async {
    if (!signedIn) throw MarketliftFailure('Sign in to save a listing.');
    final shouldSave = !savedIds.contains(listing.id);
    // Optimistic update; revert on network error.
    if (shouldSave) {
      savedIds.add(listing.id);
    } else {
      savedIds.remove(listing.id);
    }
    notifyListeners();
    try {
      await repository.setSaved(listing.id, save: shouldSave);
    } catch (_) {
      if (shouldSave) {
        savedIds.remove(listing.id);
      } else {
        savedIds.add(listing.id);
      }
      notifyListeners();
      rethrow;
    }
  }

  Future<void> activateSelling() async {
    account = await repository.activateSelling();
    notifyListeners();
  }

  @override
  void dispose() {
    _disconnect();
    _events.close();
    super.dispose();
  }
}
