import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:marketlift_mobile/core/listing_translation.dart';
import 'package:marketlift_mobile/core/marketlift_api.dart';
import 'package:marketlift_mobile/core/marketlift_state.dart';
import 'package:marketlift_mobile/design/listing_translation_view.dart';
import 'package:marketlift_mobile/models/market_models.dart';

const first = '00000000-0000-4000-8000-000000000001';
const second = '00000000-0000-4000-8000-000000000002';
final revision = List.filled(64, 'a').join();

MarketListing item(
  String id, {
  bool published = true,
  String? sourceRevision,
}) => MarketListing.fromJson({
  'id': id,
  'title': 'Original product',
  'description': 'Original description',
  'status': published ? 'published' : 'draft',
  'translationRevision': sourceRevision ?? revision,
  'location': {'countryCode': 'BR'},
});

Map<String, dynamic> translated(String id, String locale, {String? rev}) => {
  'listingId': id,
  'sourceRevision': rev ?? revision,
  'targetLocale': locale,
  'title': locale == 'pt-BR' ? 'Título traduzido' : 'Translated title',
  'description': locale == 'pt-BR'
      ? 'Descrição traduzida'
      : 'Translated description',
};

class TranslationApi extends MarketliftApi {
  final calls = <Map<String, dynamic>>[];
  Future<Map<String, dynamic>> Function(List<String>, String, String)? handler;

  @override
  Future<void> savePreference(String name, String value) async {}

  @override
  Future<Map<String, dynamic>> listingTranslations(
    List<String> ids,
    String locale,
    String mode,
  ) async {
    calls.add({'ids': ids, 'locale': locale, 'mode': mode});
    if (handler != null) return handler!(ids, locale, mode);
    return {'translations': ids.map((id) => translated(id, locale)).toList()};
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test(
    'public transport sends no cookie, credentials or original text',
    () async {
      FlutterSecureStorage.setMockInitialValues({
        'marketlift.native.cookies':
            '{"s1":"private-session","c1":"private-csrf"}',
      });
      RequestOptions? recorded;
      final publicClient = Dio();
      publicClient.interceptors.add(
        InterceptorsWrapper(
          onRequest: (options, handler) {
            recorded = options;
            handler.resolve(
              Response(
                requestOptions: options,
                data: {
                  'translations': [translated(first, 'en')],
                },
                statusCode: 200,
              ),
            );
          },
        ),
      );
      final api = MarketliftApi(publicClient: publicClient);
      await api.initialize();
      expect(api.cookieHeader, contains('private-session'));
      await api.listingTranslations([first], 'en', 'detail');
      expect(recorded!.uri.path, '/api/v1/listing-translations/');
      expect(
        recorded!.headers.keys.map((key) => key.toLowerCase()),
        isNot(contains('cookie')),
      );
      expect(
        recorded!.headers.keys.map((key) => key.toLowerCase()),
        isNot(contains('x-csrftoken')),
      );
      expect(
        recorded!.headers.keys.map((key) => key.toLowerCase()),
        isNot(contains('authorization')),
      );
      expect(recorded!.data, {
        'listingIds': [first],
        'targetLocale': 'en',
        'mode': 'detail',
      });
    },
  );

  test(
    'visible summaries batch and deduplicate, with a separate locale cache',
    () async {
      final api = TranslationApi();
      final service = ListingTranslationClient(api);
      final values = await Future.wait([
        service.lookup(item(first), 'en', TranslationMode.summary),
        service.lookup(item(second), 'en', TranslationMode.summary),
        service.lookup(item(first), 'en', TranslationMode.summary),
      ]);
      expect(api.calls.single['ids'], [first, second]);
      expect(
        values.map((value) => value!.title),
        everyElement('Translated title'),
      );
      await service.lookup(item(first), 'en', TranslationMode.summary);
      expect(api.calls.length, 1);
      final pt = await service.lookup(
        item(first),
        'pt-BR',
        TranslationMode.summary,
      );
      expect(pt!.title, 'Título traduzido');
      expect(api.calls.length, 2);
    },
  );

  test(
    'drafts, missing revisions and stale, duplicate or wrong-locale responses never translate',
    () async {
      final api = TranslationApi();
      final service = ListingTranslationClient(api);
      expect(
        await service.lookup(
          item(first, published: false),
          'en',
          TranslationMode.detail,
        ),
        isNull,
      );
      expect(
        await service.lookup(
          item(first, sourceRevision: ''),
          'en',
          TranslationMode.detail,
        ),
        isNull,
      );
      expect(api.calls, isEmpty);
      api.handler = (ids, locale, mode) async => {
        'translations': [
          translated(first, 'en', rev: List.filled(64, 'b').join()),
          translated(first, 'pt-BR'),
          translated(second, 'en'),
          translated(second, 'en'),
        ],
      };
      expect(
        await service.lookup(item(first), 'en', TranslationMode.detail),
        isNull,
      );
      expect(
        await service.lookup(item(second), 'en', TranslationMode.detail),
        isNull,
      );
    },
  );

  test(
    'provider unavailable preserves original and caches short negative result',
    () async {
      final api = TranslationApi()
        ..handler = (_, _, _) async =>
            throw MarketliftFailure('Disabled', statusCode: 503);
      final service = ListingTranslationClient(api);
      expect(
        await service.lookup(item(first), 'en', TranslationMode.detail),
        isNull,
      );
      expect(
        await service.lookup(item(first), 'en', TranslationMode.detail),
        isNull,
      );
      expect(api.calls.length, 1);
    },
  );

  testWidgets(
    'locale change fences old response and allows show-original toggle',
    (tester) async {
      final pending = <String, Completer<Map<String, dynamic>>>{
        'en': Completer<Map<String, dynamic>>(),
        'pt-BR': Completer<Map<String, dynamic>>(),
      };
      final api = TranslationApi()
        ..handler = (_, locale, _) => pending[locale]!.future;
      final app = MarketliftState(api: api)..language = 'en';
      await tester.pumpWidget(
        ChangeNotifierProvider.value(
          value: app,
          child: MaterialApp(
            home: Scaffold(
              body: ListingTranslationView(
                item: item(first),
                mode: TranslationMode.detail,
                publicSurface: true,
                builder: (_, text) => Column(
                  children: [
                    Text(text.title),
                    Text(text.description),
                    if (text.available)
                      TextButton(
                        onPressed: text.toggle,
                        child: Text(text.original ? 'Translation' : 'Original'),
                      ),
                  ],
                ),
              ),
            ),
          ),
        ),
      );
      expect(find.text('Original product'), findsOneWidget);
      await tester.pump(const Duration(milliseconds: 70));
      expect(api.calls.single['locale'], 'en');
      app.setLanguage('pt');
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 70));
      expect(api.calls.last['locale'], 'pt-BR');
      pending['pt-BR']!.complete({
        'translations': [translated(first, 'pt-BR')],
      });
      await tester.pumpAndSettle();
      expect(find.text('Título traduzido'), findsOneWidget);
      expect(find.text('Descrição traduzida'), findsOneWidget);
      pending['en']!.complete({
        'translations': [translated(first, 'en')],
      });
      await tester.pumpAndSettle();
      expect(find.text('Translated title'), findsNothing);
      await tester.tap(find.text('Original'));
      await tester.pumpAndSettle();
      expect(find.text('Original product'), findsOneWidget);
      await tester.tap(find.text('Translation'));
      await tester.pumpAndSettle();
      expect(find.text('Título traduzido'), findsOneWidget);
      await tester.pumpWidget(const SizedBox());
      app.dispose();
    },
  );
}
