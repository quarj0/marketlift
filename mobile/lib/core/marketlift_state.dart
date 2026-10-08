import 'package:flutter/foundation.dart';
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

  bool get signedIn => account != null;
  bool get portuguese => language == 'pt';

  String t(String pt, String en) => portuguese ? pt : en;

  Future<void> initialize() async {
    try {
      await api.initialize();
      account = await repository.session();
      if (signedIn) await refreshSaved();
    } catch (_) {
      // Guests can still browse when the network is unavailable.
    } finally {
      ready = true;
      notifyListeners();
    }
  }

  void setLanguage(String value) {
    if (value != 'pt' && value != 'en') return;
    language = value;
    notifyListeners();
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
    try {
      await refreshSaved();
    } catch (_) {
      // Authentication succeeded even if saved listings fail to refresh.
    }
  }

  Future<void> verified(MarketUser value) async {
    account = value;
    notifyListeners();
    try {
      await refreshSaved();
    } catch (_) {}
  }

  Future<void> signOut() async {
    await repository.signOut();
    account = null;
    savedIds.clear();
    notifyListeners();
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
}
