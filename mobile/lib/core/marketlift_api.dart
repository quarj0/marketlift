import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class MarketliftFailure implements Exception {
  MarketliftFailure(this.message, {this.statusCode});
  final String message;
  final int? statusCode;
  @override
  String toString() => message;
}

/// Stores the native Django session in the device Keychain/Keystore.
class MarketliftApi {
  MarketliftApi({String? baseUrl, Dio? client, Dio? publicClient})
    : baseUrl =
          (baseUrl ??
                  const String.fromEnvironment(
                    'MARKETLIFT_API_URL',
                    defaultValue: 'https://api.marketlift.com.br',
                  ))
              .replaceAll(RegExp(r'/$'), ''),
      _publicDio =
          publicClient ??
          Dio(
            BaseOptions(
              connectTimeout: const Duration(seconds: 8),
              receiveTimeout: const Duration(seconds: 8),
              followRedirects: false,
              contentType: Headers.jsonContentType,
              headers: {'Accept': 'application/json'},
            ),
          ),
      _dio =
          client ??
          Dio(
            BaseOptions(
              connectTimeout: const Duration(seconds: 12),
              receiveTimeout: const Duration(seconds: 20),
              contentType: Headers.jsonContentType,
              headers: {'Accept': 'application/json'},
            ),
          );

  final String baseUrl;
  final Dio _dio;
  final Dio _publicDio;
  final FlutterSecureStorage _storage = const FlutterSecureStorage();
  final Map<String, String> _cookies = {};
  String? _csrfToken;
  Future<void>? _csrfLoading;
  int _sessionGeneration = 0;
  Future<void> _cookieWrites = Future.value();

  // An old request must never restore cookies or retry under a new session.
  void beginSessionTransition() {
    _sessionGeneration++;
    _csrfToken = null;
    _csrfLoading = null;
  }

  void _assertSession(int generation) {
    if (generation != _sessionGeneration) {
      throw MarketliftFailure('The session changed. Please try again.');
    }
  }

  Future<void> _persistCookies(String? encoded) {
    final next = _cookieWrites.then((_) {
      if (encoded == null) {
        return _storage.delete(key: 'marketlift.native.cookies');
      }
      return _storage.write(key: 'marketlift.native.cookies', value: encoded);
    });
    // Preserve ordering even when an earlier secure storage operation failed.
    _cookieWrites = next.catchError((Object _) {});
    return next;
  }

  String get cookieHeader =>
      _cookies.entries.map((entry) => '${entry.key}=${entry.value}').join('; ');

  Uri get socketUrl {
    final uri = Uri.parse(baseUrl);
    return uri.replace(
      scheme: uri.scheme == 'https' ? 'wss' : 'ws',
      path: '/ws/realtime/',
      query: null,
    );
  }

  /// Django Channels validates websocket Origin even for non-browser clients.
  /// The origin must also be configured in the backend allowed origins.
  static const websocketOrigin = String.fromEnvironment(
    'MARKETLIFT_WEBSOCKET_ORIGIN',
    defaultValue: 'https://marketlift.com.br',
  );

  Map<String, String> get socketHeaders => {
    'Origin': websocketOrigin,
    if (cookieHeader.isNotEmpty) 'Cookie': cookieHeader,
  };

  Future<String?> preference(String name) =>
      _storage.read(key: 'marketlift.preference.$name');
  Future<void> savePreference(String name, String value) =>
      _storage.write(key: 'marketlift.preference.$name', value: value);

  Future<void> initialize() async {
    final generation = _sessionGeneration;
    try {
      final value = await _storage.read(key: 'marketlift.native.cookies');
      if (value == null || generation != _sessionGeneration) return;
      final decoded = jsonDecode(value);
      if (decoded is Map) {
        for (final item in decoded.entries) {
          _cookies[item.key.toString()] = item.value.toString();
        }
      }
    } catch (_) {
      if (generation == _sessionGeneration) _cookies.clear();
    }
  }

  bool _recognizedCookie(String name) =>
      name == 's1' ||
      name == '__Host-s1' ||
      name == 'c1' ||
      name == '__Host-c1' ||
      name == 'marketlift_sessionid' ||
      name == 'csrftoken';

  Future<void> _capture(Response<dynamic> response, int generation) async {
    _assertSession(generation);
    var changed = false;
    for (final cookie in response.headers['set-cookie'] ?? const <String>[]) {
      final first = cookie.split(';').first;
      final equals = first.indexOf('=');
      if (equals < 1) continue;
      final key = first.substring(0, equals).trim();
      final value = first.substring(equals + 1).trim();
      if (!_recognizedCookie(key)) continue;
      if (value.isEmpty || cookie.toLowerCase().contains('max-age=0')) {
        _cookies.remove(key);
      } else {
        _cookies[key] = value;
      }
      changed = true;
    }
    if (changed) {
      await _persistCookies(jsonEncode(_cookies));
      _assertSession(generation);
    }
  }

  Future<Response<dynamic>> _raw(
    String method,
    String path, {
    Object? body,
    Map<String, String>? headers,
    Map<String, dynamic>? query,
    ResponseType? responseType,
  }) async {
    final generation = _sessionGeneration;
    final effectiveHeaders = <String, String>{
      if (cookieHeader.isNotEmpty) 'Cookie': cookieHeader,
      ...?headers,
    };
    try {
      final response = await _dio.request<dynamic>(
        '$baseUrl$path',
        data: body,
        queryParameters: query,
        options: Options(
          method: method,
          headers: effectiveHeaders,
          responseType: responseType,
          receiveTimeout: responseType == ResponseType.bytes
              ? const Duration(seconds: 60)
              : null,
        ),
      );
      await _capture(response, generation);
      return response;
    } on DioException catch (error) {
      _assertSession(generation);
      if (error.response != null) await _capture(error.response!, generation);
      final data = error.response?.data;
      final detail = data is Map
          ? data['detail'] ?? data['message'] ?? data['errors']
          : null;
      throw MarketliftFailure(
        detail is String
            ? detail
            : 'Unable to complete this request. Try again.',
        statusCode: error.response?.statusCode,
      );
    }
  }

  Future<void> _ensureCsrf() async {
    if (_csrfToken != null) return;
    if (_csrfLoading != null) return _csrfLoading;
    final generation = _sessionGeneration;
    final future = () async {
      final response = await _raw('GET', '/api/v1/auth/csrf/');
      _assertSession(generation);
      final data = response.data;
      _csrfToken = data is Map ? (data['csrfToken'] ?? '').toString() : '';
      if (_csrfToken == null || _csrfToken!.isEmpty) {
        throw MarketliftFailure('Could not start a secure session.');
      }
    }();
    _csrfLoading = future;
    try {
      await future;
    } finally {
      if (generation == _sessionGeneration && identical(_csrfLoading, future)) {
        _csrfLoading = null;
      }
    }
  }

  Future<dynamic> request(
    String method,
    String path, {
    Object? body,
    Map<String, dynamic>? query,
    bool csrf = true,
  }) async {
    final generation = _sessionGeneration;
    final writes = method != 'GET' && method != 'HEAD';
    if (csrf && writes) await _ensureCsrf();
    _assertSession(generation);
    final headers = <String, String>{
      if (writes && csrf && _csrfToken != null) 'X-CSRFToken': _csrfToken!,
      if (writes && csrf) 'Referer': '$websocketOrigin/',
    };
    try {
      final response = await _raw(
        method,
        path,
        body: body,
        query: query,
        headers: headers,
      );
      return response.data;
    } on MarketliftFailure catch (error) {
      _assertSession(generation);
      if (!writes || !csrf || error.statusCode != 403) rethrow;
      _csrfToken = null;
      await _ensureCsrf();
      _assertSession(generation);
      final response = await _raw(
        method,
        path,
        body: body,
        query: query,
        headers: {'X-CSRFToken': _csrfToken!, 'Referer': '$websocketOrigin/'},
      );
      return response.data;
    }
  }

  Future<Map<String, dynamic>> get(
    String path, {
    Map<String, dynamic>? query,
  }) async => _object(await request('GET', path, query: query));

  Future<List<int>> getBytes(String path) async {
    final response = await _raw(
      'GET',
      path,
      headers: const {'Accept': 'application/x-ndjson'},
      responseType: ResponseType.bytes,
    );
    final data = response.data;
    if (data is List<int>) return data;
    if (data is String) return utf8.encode(data);
    return const [];
  }

  Future<Map<String, dynamic>> post(
    String path,
    Map<String, dynamic> payload,
  ) async => _object(await request('POST', path, body: payload));

  Future<Map<String, dynamic>> graphql(
    String document, [
    Map<String, dynamic> variables = const {},
  ]) async {
    final raw = await post('/graphql/', {
      'query': document,
      'variables': variables,
    });
    final errors = raw['errors'];
    if (errors is List && errors.isNotEmpty) {
      final first = errors.first;
      throw MarketliftFailure(
        first is Map
            ? (first['message'] ?? 'Query failed.').toString()
            : 'Query failed.',
      );
    }
    return _object(raw['data']);
  }

  /// Public translation lookup deliberately uses an independent transport:
  /// no Django session, CSRF cookie, account identity or source text is sent.
  Future<Map<String, dynamic>> listingTranslations(
    List<String> ids,
    String locale,
    String mode,
  ) async {
    final response = await _publicDio.post<dynamic>(
      '$baseUrl/api/v1/listing-translations/',
      data: {'listingIds': ids, 'targetLocale': locale, 'mode': mode},
      options: Options(followRedirects: false),
    );
    return _object(response.data);
  }

  Future<void> uploadBytes(
    String url,
    List<int> bytes, {
    required String method,
    required Map<String, String> headers,
    Map<String, String> fields = const {},
    required String contentType,
  }) async {
    final generation = _sessionGeneration;
    final origin = Uri.parse(baseUrl);
    final parsed = Uri.tryParse(url.trim());
    if (parsed == null ||
        url.trim().isEmpty ||
        bytes.isEmpty ||
        !['PUT', 'POST'].contains(method.toUpperCase())) {
      throw MarketliftFailure('Invalid upload target.');
    }
    final target = parsed.hasScheme ? parsed : origin.resolveUri(parsed);
    final sameHost =
        target.host == origin.host &&
        target.scheme == origin.scheme &&
        target.port == origin.port;
    if (target.host.isEmpty ||
        target.userInfo.isNotEmpty ||
        target.hasFragment ||
        (target.scheme != 'https' && !(sameHost && origin.scheme == 'http'))) {
      throw MarketliftFailure('Invalid secure upload target.');
    }
    // Only the presigned storage headers are forwarded. Session credentials
    // are explicitly attached only on the exact API origin.
    final sentHeaders = <String, String>{...headers};
    sentHeaders.removeWhere(
      (key, _) => [
        'cookie',
        'authorization',
        'proxy-authorization',
        'x-csrftoken',
        'referer',
        'content-length',
        'transfer-encoding',
      ].contains(key.toLowerCase()),
    );
    if (sameHost) {
      await _ensureCsrf();
      _assertSession(generation);
      sentHeaders['Cookie'] = cookieHeader;
      sentHeaders['X-CSRFToken'] = _csrfToken!;
      sentHeaders['Referer'] = '$websocketOrigin/';
    }

    Object data;
    if (fields.isNotEmpty) {
      data = FormData.fromMap({
        ...fields,
        'file': MultipartFile.fromBytes(bytes, filename: 'upload'),
      });
      sentHeaders.removeWhere((key, _) => key.toLowerCase() == 'content-type');
    } else {
      data = Stream<List<int>>.value(bytes);
      if (!sentHeaders.keys.any((key) => key.toLowerCase() == 'content-type')) {
        sentHeaders['Content-Type'] = contentType;
      }
      // R2/S3 raw PUT signatures expect a known length, not chunked upload.
      sentHeaders['Content-Length'] = bytes.length.toString();
    }
    try {
      await _dio.requestUri<dynamic>(
        target,
        data: data,
        options: Options(
          method: method.toUpperCase(),
          headers: sentHeaders,
          followRedirects: false,
          sendTimeout: const Duration(minutes: 2),
          receiveTimeout: const Duration(seconds: 60),
          contentType: fields.isNotEmpty ? 'multipart/form-data' : contentType,
        ),
      );
      _assertSession(generation);
    } on DioException {
      _assertSession(generation);
      throw MarketliftFailure('Could not upload this file. Please try again.');
    }
  }

  Future<void> clearSession() async {
    beginSessionTransition();
    _cookies.clear();
    await _persistCookies(null);
  }

  Map<String, dynamic> _object(Object? value) => value is Map
      ? value.map((key, item) => MapEntry(key.toString(), item))
      : <String, dynamic>{};
}
