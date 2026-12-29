import 'package:flutter/foundation.dart';
import 'package:google_sign_in/google_sign_in.dart';

import '../data/marketlift_repository.dart';
import '../models/market_models.dart';
import 'marketlift_api.dart';

abstract class GoogleIdentityProvider {
  bool get supported;
  Future<String?> authenticate(String serverClientId);
  Future<void> signOut();
}

/// Uses Google Play services/Credential Manager, never an embedded WebView.
class AndroidGoogleIdentityProvider implements GoogleIdentityProvider {
  final GoogleSignIn _google = GoogleSignIn.instance;
  Future<void>? _initialization;
  String? _serverClientId;

  @override
  bool get supported =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.android;

  @override
  Future<String?> authenticate(String serverClientId) async {
    if (!supported)
      throw MarketliftFailure(
        'Google sign-in is not available on this device.',
      );
    if (_serverClientId != null && _serverClientId != serverClientId) {
      throw MarketliftFailure(
        'Sign-in configuration changed. Restart Marketlift and try again.',
      );
    }
    _serverClientId = serverClientId;
    try {
      _initialization ??= _google.initialize(serverClientId: serverClientId);
      await _initialization;
      // Always allow explicit account selection after Marketlift logout.
      // Marketlift does not persist the Google token.
      await _google.signOut();
      final account = await _google.authenticate();
      final token = account.authentication.idToken;
      if (token == null || token.isEmpty) {
        throw MarketliftFailure(
          'Google did not return an identity token. Try email sign-in.',
        );
      }
      return token;
    } on GoogleSignInException catch (error) {
      if (error.code == GoogleSignInExceptionCode.canceled ||
          error.code == GoogleSignInExceptionCode.interrupted)
        return null;
      throw MarketliftFailure(
        'Google sign-in could not start. Try again or use email sign-in.',
      );
    }
  }

  @override
  Future<void> signOut() async {
    if (_initialization == null) return;
    await _initialization;
    await _google.signOut();
  }
}

class NativeGoogleResult {
  const NativeGoogleResult({
    this.user,
    this.verificationId,
    this.canceled = false,
  });
  final MarketUser? user;
  final String? verificationId;
  final bool canceled;
}

class NativeGoogleAuth {
  NativeGoogleAuth(this.repository, this.provider);
  final MarketliftRepository repository;
  final GoogleIdentityProvider provider;
  bool _busy = false;

  Future<Map<String, dynamic>> status() async {
    if (!provider.supported) return {'enabled': false};
    return repository.googleNativeStatus();
  }

  Future<NativeGoogleResult> signIn() async {
    if (_busy)
      throw MarketliftFailure('Google sign-in is already in progress.');
    _busy = true;
    try {
      final config = await status();
      final serverId = textOf(config['serverClientId']);
      if (config['enabled'] != true || serverId.isEmpty) {
        throw MarketliftFailure(
          'Google sign-in is currently unavailable. Use email sign-in.',
        );
      }
      final token = await provider.authenticate(serverId);
      if (token == null) return const NativeGoogleResult(canceled: true);
      final result = await repository.googleNativeSignIn(token, terms: true);
      if (result['requiresVerification'] == true &&
          textOf(result['id']).isNotEmpty) {
        return NativeGoogleResult(verificationId: textOf(result['id']));
      }
      final user = objectOf(result['user']);
      if (result['authenticated'] != true || textOf(user['id']).isEmpty) {
        throw MarketliftFailure(
          'Could not confirm your Marketlift session. Try again.',
        );
      }
      return NativeGoogleResult(user: MarketUser.fromJson(user));
    } finally {
      _busy = false;
    }
  }
}
