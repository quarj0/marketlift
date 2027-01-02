import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:web_socket_channel/io.dart';
import 'package:flutter/material.dart';

import '../data/marketlift_repository.dart';
import '../core/marketlift_api.dart';
import '../models/market_models.dart';

class MarketliftState extends ChangeNotifier {
  MarketliftState() : api = MarketliftApi() {
    repository = MarketliftRepository(api);
  }

  final MarketliftApi api;
  late final MarketliftRepository repository;
  MarketUser? account;
  bool ready = false;
  String language = 'pt';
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

  static const _onboardingKey = 'marketlift_onboarding_seen';
  static const _languageKey = 'marketlift_language';
  final FlutterSecureStorage _prefs = const FlutterSecureStorage();
  bool onboardingSeen = false;

  Future<void> completeOnboarding() async {
    onboardingSeen = true;
    notifyListeners();
    try {
      await _prefs.write(key: _onboardingKey, value: '1');
    } catch (_) {
      // The flag is a convenience; failing to persist must not block the app.
    }
  }

  Future<void> initialize() async {
    try {
      onboardingSeen = await _prefs.read(key: _onboardingKey) == '1';
      final savedLanguage = await _prefs.read(key: _languageKey);
      if (savedLanguage == 'pt' || savedLanguage == 'en') {
        language = savedLanguage!;
      }
    } catch (_) {
      // Fall back to first-run defaults when secure storage is unavailable.
    }
    try {
      await api.initialize();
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
  notifyListeners();
  _prefs.write(key: _languageKey, value: value).catchError((_) {});
  }

  Future<void> refreshSaved() async {
    if (!signedIn) {
      savedIds.clear();
      notifyListeners();
      return;
    }
    final saved = await repository.saved();
    savedIds
      ..clear()
      ..addAll(saved.map((item) => item.id));
    notifyListeners();
  }

  Future<void> signIn(String identifier, String password) async {
    account = await repository.signIn(identifier, password);
    notifyListeners();
    connectRealtime();
    try {
      await refreshSaved();
    } catch (_) {
      // Authentication succeeded even if saved listings fail to refresh.
    }
  }

  Future<void> verified(MarketUser value) async {
    account = value;
    notifyListeners();
    connectRealtime();
    try {
      await refreshSaved();
    } catch (_) {}
  }

  Future<void> signOut() async {
    _disconnect();
    try {
      await repository.signOut();
    } finally {
      // Logout must clear local identity even when the server is unreachable.
      account = null;
      savedIds.clear();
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
