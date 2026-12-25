import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

typedef Json = Map<String, dynamic>;

class DeliveryError implements Exception {
  const DeliveryError(this.status, this.code);
  final int status;
  final String code;
  bool get revoked => status == 401 || status == 403;
  bool get uncertain => status == 0 || status >= 500;
}

abstract class CourierApi {
  Future<Json> signIn(String identifier, String password);
  Future<Json> me();
  Future<Json> onboarding();
  Future<Json> assignments({required bool history, required int offset});
  Future<Json> assignment(String id);
  Future<Json> availability(bool value);
  Future<Json> action(String id, String action, Json body, String key);
  Future<void> signOut();
  Future<void> forget();
}

abstract class SessionVault {
  Future<String?> read();
  Future<void> write(String data);
  Future<void> clear();
}

class SecureSessionVault implements SessionVault {
  SecureSessionVault();
  final _secure = const FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
    iOptions: IOSOptions(
      accessibility: KeychainAccessibility.unlocked_this_device,
    ),
  );
  static const _key = 'courier_session_v1';
  @override
  Future<String?> read() => _secure.read(key: _key);
  @override
  Future<void> write(String data) => _secure.write(key: _key, value: data);
  @override
  Future<void> clear() => _secure.delete(key: _key);
}

/// Uses a single explicitly trusted HTTPS origin. No automatic redirects,
/// shared browser cookies, proxy credentials, or logging of request bodies.
class NativeCourierApi implements CourierApi {
  NativeCourierApi({
    required Uri origin,
    required SessionVault vault,
    HttpClient? client,
  }) : this._(origin, vault, client ?? HttpClient());

  NativeCourierApi._(this._origin, this._vault, this._client) {
    final origin = _origin;
    if (origin.scheme != 'https' ||
        origin.host.isEmpty ||
        origin.userInfo.isNotEmpty ||
        origin.hasQuery ||
        origin.hasFragment ||
        (origin.path.isNotEmpty && origin.path != '/')) {
      throw ArgumentError('HTTPS API origin required');
    }
    _client.connectionTimeout = const Duration(seconds: 12);
  }

  final Uri _origin;
  final SessionVault _vault;
  final HttpClient _client;
  final Map<String, String> _cookies = {};
  static const _cookieNames = {
    's1',
    '__Host-s1',
    'c1',
    '__Host-c1',
    'marketlift_sessionid',
    'sessionid',
    'csrftoken',
  };
  bool _loaded = false;
  int _epoch = 0;
  String? _csrf;
  Future<void> _storageTail = Future.value();

  Future<void> _store(Future<void> Function() task) {
    final next = _storageTail.then((_) => task());
    _storageTail = next.catchError((Object _) {});
    return next;
  }

  Future<void> _restore() async {
    if (_loaded) return;
    final epoch = _epoch;
    await _storageTail;
    final saved = await _vault.read();
    if (epoch != _epoch) throw const DeliveryError(401, 'session_changed');
    _loaded = true;
    if (saved == null) return;
    try {
      final data = jsonDecode(saved) as Json;
      if (data['origin'] != _origin.origin) return;
      final values = data['cookies'] as Json;
      for (final entry in values.entries) {
        if (_cookieNames.contains(entry.key) && entry.value is String) {
          _cookies[entry.key] = entry.value as String;
        }
      }
    } on FormatException {
      await forget();
    } on TypeError {
      await forget();
    }
  }

  Future<Json> _request(
    String method,
    String path, {
    Json? body,
    String? key,
    bool checkCsrf = true,
  }) async {
    await _restore();
    final epoch = _epoch;
    if (method != 'GET' && checkCsrf && _csrf == null) {
      final response = await _request('GET', '/api/v1/auth/csrf/');
      if (epoch != _epoch) throw const DeliveryError(401, 'session_changed');
      final token = response['csrfToken'];
      if (token is! String || token.isEmpty) {
        throw const DeliveryError(0, 'invalid_response');
      }
      _csrf = token;
    }

    try {
      final uri = _origin.resolve(path);
      if (uri.origin != _origin.origin) {
        throw StateError('Unexpected API origin');
      }
      final response = await (() async {
        final request = await _client.openUrl(method, uri);
        if (epoch != _epoch) {
          request.abort();
          throw const DeliveryError(401, 'session_changed');
        }
        request.followRedirects = false;
        request.headers.set(HttpHeaders.acceptHeader, 'application/json');
        request.headers.set('Cache-Control', 'no-store');
        request.headers.set(HttpHeaders.refererHeader, '${_origin.origin}/');
        if (_cookies.isNotEmpty) {
          request.headers.set(
            HttpHeaders.cookieHeader,
            _cookies.entries.map((e) => '${e.key}=${e.value}').join('; '),
          );
        }
        if (method != 'GET' && _csrf != null) {
          request.headers.set('X-CSRFToken', _csrf!);
        }
        if (key != null) request.headers.set('Idempotency-Key', key);
        if (body != null) {
          request.headers.contentType = ContentType.json;
          request.write(jsonEncode(body));
        }
        return request.close();
      })().timeout(const Duration(seconds: 20));
      final bytes = <int>[];
      await response.timeout(const Duration(seconds: 15)).forEach((chunk) {
        bytes.addAll(chunk);
        if (bytes.length > 2 * 1024 * 1024) {
          throw const DeliveryError(0, 'invalid_response');
        }
      });
      if (epoch != _epoch) throw const DeliveryError(401, 'session_changed');
      for (final cookie in response.cookies) {
        if (!_cookieNames.contains(cookie.name)) continue;
        if (cookie.maxAge != null && cookie.maxAge! <= 0 ||
            cookie.value.isEmpty ||
            cookie.expires?.isBefore(DateTime.now()) == true) {
          _cookies.remove(cookie.name);
        } else {
          _cookies[cookie.name] = cookie.value;
        }
      }
      await _store(() async {
        if (_epoch != epoch) return;
        await _vault.write(
          jsonEncode({'origin': _origin.origin, 'cookies': _cookies}),
        );
      });
      if (epoch != _epoch) throw const DeliveryError(401, 'session_changed');
      if (response.statusCode >= 300) {
        String code = 'request_failed';
        try {
          final error = jsonDecode(utf8.decode(bytes));
          if (error is Json && error['code'] is String) {
            code = error['code'] as String;
          }
        } on FormatException {
          // Never display/log arbitrary server response text.
        }
        throw DeliveryError(response.statusCode, code);
      }
      if (response.statusCode == 204) return {};
      final parsed = jsonDecode(utf8.decode(bytes));
      if (parsed is! Json) throw const DeliveryError(0, 'invalid_response');
      return parsed;
    } on DeliveryError {
      rethrow;
    } on TimeoutException {
      throw const DeliveryError(0, 'network');
    } on IOException {
      throw const DeliveryError(0, 'network');
    } on FormatException {
      throw const DeliveryError(0, 'invalid_response');
    }
  }

  static const _base = '/api/v1/delivery';

  @override
  Future<Json> signIn(String identifier, String password) async {
    await forget();
    try {
      await _request(
        'POST',
        '/api/v1/auth/login/',
        body: {'emailOrPhone': identifier, 'password': password},
      );
      // Django rotates CSRF when establishing a login session.
      _csrf = null;
      return await me();
    } catch (_) {
      await signOut().catchError((Object _) {});
      rethrow;
    }
  }

  @override
  Future<Json> me() => _request('GET', '$_base/me/');
  @override
  Future<Json> onboarding() => _request('POST', '$_base/onboarding/', body: {});
  @override
  Future<Json> assignments({
    required bool history,
    required int offset,
  }) => _request(
    'GET',
    '$_base/assignments/?history=${history ? 1 : 0}&limit=30&offset=$offset',
  );
  @override
  Future<Json> assignment(String id) =>
      _request('GET', '$_base/assignments/${Uri.encodeComponent(id)}/');
  @override
  Future<Json> availability(bool value) =>
      _request('PATCH', '$_base/availability/', body: {'available': value});
  @override
  Future<Json> action(String id, String action, Json body, String key) {
    if (!{
      'accept',
      'decline',
      'start',
      'complete',
      'exception',
      'return',
      'location',
    }.contains(action)) {
      throw ArgumentError('Unsupported courier action');
    }
    return _request(
      'POST',
      '$_base/assignments/${Uri.encodeComponent(id)}/$action/',
      body: body,
      key: key,
    );
  }

  @override
  Future<void> forget() async {
    _epoch++;
    _loaded = true;
    _cookies.clear();
    _csrf = null;
    await _store(_vault.clear);
  }

  @override
  Future<void> signOut() async {
    try {
      await _request('POST', '/api/v1/auth/logout/');
    } finally {
      await forget();
    }
  }
}
