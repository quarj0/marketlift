import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:marketlift_delivery/api.dart';

class MemoryVault implements SessionVault {
  String? data;
  @override
  Future<String?> read() async => data;
  @override
  Future<void> write(String value) async => data = value;
  @override
  Future<void> clear() async => data = null;
}

class TestHeaders implements HttpHeaders {
  final values = <String, String>{};
  @override
  void set(String name, Object value, {bool preserveHeaderCase = false}) {
    values[name.toLowerCase()] = value.toString();
  }

  @override
  set contentType(ContentType? value) => set('content-type', value.toString());
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class TestResponse extends Stream<List<int>> implements HttpClientResponse {
  TestResponse(this.statusCode, Json data, [this.cookies = const []])
    : _stream = Stream.value(utf8.encode(jsonEncode(data)));
  final Stream<List<int>> _stream;
  @override
  final int statusCode;
  @override
  final List<Cookie> cookies;
  @override
  StreamSubscription<List<int>> listen(
    void Function(List<int>)? onData, {
    Function? onError,
    void Function()? onDone,
    bool? cancelOnError,
  }) => _stream.listen(
    onData,
    onError: onError,
    onDone: onDone,
    cancelOnError: cancelOnError,
  );
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class TestRequest implements HttpClientRequest {
  TestRequest(this.method, this.uri, this.respond);
  final String method;
  final Uri uri;
  final TestResponse Function(TestRequest) respond;
  @override
  final headers = TestHeaders();
  @override
  bool followRedirects = true;
  String? body;
  @override
  void write(Object? object) {
    body = object.toString();
  }

  @override
  Future<HttpClientResponse> close() async => respond(this);
  @override
  void abort([Object? exception, StackTrace? stackTrace]) {}
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class TestClient implements HttpClient {
  final requests = <TestRequest>[];
  @override
  Duration? connectionTimeout;

  @override
  Future<HttpClientRequest> openUrl(String method, Uri url) async {
    final request = TestRequest(method, url, (r) {
      return switch (r.uri.path) {
        '/api/v1/auth/csrf/' => TestResponse(
          200,
          {'csrfToken': 'masked'},
          [Cookie('c1', 'csrf')],
        ),
        '/api/v1/auth/login/' => TestResponse(
          200,
          {'authenticated': true},
          [Cookie('s1', 'LOGIN_SECRET')],
        ),
        '/api/v1/auth/logout/' => TestResponse(204, {}, []),
        '/api/v1/delivery/me/' => TestResponse(200, {
          'active': true,
          'available': true,
        }),
        '/api/v1/delivery/availability/' => TestResponse(200, {
          'available': false,
        }),
        '/api/v1/delivery/assignments/id/accept/' => TestResponse(200, {
          'id': 'id',
        }),
        _ => TestResponse(404, {'code': 'not_found'}),
      };
    });
    requests.add(request);
    return request;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  test('native API forbids insecure origins and base paths', () {
    for (final url in [
      'http://api.example.test',
      'https://user:pass@api.example.test',
      'https://api.example.test/other',
    ]) {
      expect(
        () => NativeCourierApi(origin: Uri.parse(url), vault: MemoryVault()),
        throwsArgumentError,
      );
    }
  });

  test(
    'csrf login rotates, only trusted cookies persist, action key kept, logout clears',
    () async {
      final vault = MemoryVault();
      final http = TestClient();
      final api = NativeCourierApi(
        origin: Uri.parse('https://api.example.test'),
        vault: vault,
        client: http,
      );
      expect(
        (await api.signIn('rider@example.test', 'password'))['active'],
        true,
      );
      expect(http.requests[1].headers.values['x-csrftoken'], 'masked');
      expect(http.requests[1].headers.values['cookie'], 'c1=csrf');
      expect(
        http.requests[2].headers.values['cookie'],
        contains('s1=LOGIN_SECRET'),
      );
      expect(vault.data, contains('LOGIN_SECRET'));
      await api.availability(false);
      expect(
        http.requests.where((r) => r.uri.path.endsWith('/csrf/')).length,
        2,
      );
      await api.action('id', 'accept', {}, 'stable-key');
      expect(
        http.requests.last.headers.values['idempotency-key'],
        'stable-key',
      );
      expect(http.requests.every((r) => !r.followRedirects), true);
      await api.signOut();
      expect(vault.data, isNull);
    },
  );

  test('session from different origin is not attached to requests', () async {
    final vault =
        MemoryVault()
          ..data = jsonEncode({
            'origin': 'https://old.example.test',
            'cookies': {'s1': 'wrong-secret'},
          });
    final http = TestClient();
    final api = NativeCourierApi(
      origin: Uri.parse('https://api.example.test'),
      vault: vault,
      client: http,
    );
    await api.me();
    expect(http.requests.first.headers.values['cookie'], isNull);
  });
}
