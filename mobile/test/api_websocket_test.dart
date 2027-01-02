import 'package:flutter_test/flutter_test.dart';
import 'package:marketlift_mobile/core/marketlift_api.dart';

void main() {
  test('native websocket connects over WSS with an allowed Origin', () {
    final api = MarketliftApi(baseUrl: 'https://api.marketlift.com.br/');
    expect(api.socketUrl.scheme, 'wss');
    expect(api.socketUrl.path, '/ws/realtime/');
    expect(api.socketHeaders['Origin'], MarketliftApi.websocketOrigin);
    // Anonymous connections never attach an empty authentication cookie.
    expect(api.socketHeaders.containsKey('Cookie'), isFalse);
  });

  test('native HTTP requests carry the web Origin and Referer for Django CSRF', () {
    final api = MarketliftApi(baseUrl: 'https://api.marketlift.com.br/');
    expect(api.originHeaders['Origin'], 'https://marketlift.com.br');
    expect(api.originHeaders['Referer'], 'https://marketlift.com.br/');
  });

  test('local websocket URL uses WS for local non-TLS development', () {
    final api = MarketliftApi(baseUrl: 'http://127.0.0.1:8000');
    expect(api.socketUrl.toString(), 'ws://127.0.0.1:8000/ws/realtime/');
  });
}
