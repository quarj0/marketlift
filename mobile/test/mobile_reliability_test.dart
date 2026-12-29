import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:marketlift_mobile/screens/delivery_progress.dart';
import 'package:marketlift_mobile/screens/markets.dart';
import 'package:marketlift_mobile/main.dart';
import 'package:go_router/go_router.dart';
import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:marketlift_mobile/core/category_photos.dart';
import 'package:marketlift_mobile/core/listing_media.dart';
import 'package:marketlift_mobile/core/marketlift_api.dart';
import 'package:marketlift_mobile/core/marketlift_state.dart';
import 'package:marketlift_mobile/core/native_google_auth.dart';
import 'package:marketlift_mobile/data/marketlift_repository.dart';
import 'package:marketlift_mobile/models/market_models.dart';

class ReliabilityApi extends MarketliftApi {
  Completer<Map<String, dynamic>>? saveResponse;
  Completer<Map<String, dynamic>>? savedRefresh;
  Completer<Map<String, dynamic>>? activationResponse;
  final List<String> queries = [];
  Map<String, dynamic>? listingInput;
  Map<String, dynamic>? progress;
  bool progressRequested = false;

  @override
  Future<void> initialize() async {}

  @override
  Future<String?> preference(String name) async => null;

  @override
  Future<Map<String, dynamic>> get(
    String path, {
    Map<String, dynamic>? query,
  }) async {
    if (path == '/api/v1/delivery/orders/order/progress/') {
      progressRequested = true;
      if (progress == null) throw MarketliftFailure('Missing', statusCode: 404);
      return progress!;
    }
    if (path == '/api/v1/market/') {
      return {
        'listingMedia': {'minListingImages': 4, 'maxListingImages': 8},
      };
    }
    return {
      'authenticated': true,
      'user': {'id': 'old'},
    };
  }

  @override
  Future<Map<String, dynamic>> post(
    String path,
    Map<String, dynamic> payload,
  ) async => {};

  @override
  Future<void> clearSession() async {}

  @override
  Future<Map<String, dynamic>> graphql(
    String document, [
    Map<String, dynamic> variables = const {},
  ]) async {
    queries.add(document);
    if (document.contains('MobileCategories')) {
      return {'categories': categoryFixture};
    }
    if (document.contains('MobilePublish')) {
      listingInput = Map<String, dynamic>.from(variables['input'] as Map);
      return {
        'createAndPublishListing': {'id': 'listing', 'slug': 'job'},
      };
    }
    if (document.contains('MobileSave(')) return saveResponse!.future;
    if (document.contains('MobileSaved') && savedRefresh != null)
      return savedRefresh!.future;
    if (document.contains('activateSelling')) return activationResponse!.future;
    return {'mySavedListings': []};
  }
}

class NoGoogle implements GoogleIdentityProvider {
  @override
  bool get supported => false;
  @override
  Future<String?> authenticate(String serverClientId) async => null;
  @override
  Future<void> signOut() async {}
}

const categoryFixture = <Map<String, dynamic>>[
  {
    'id': 'electronics',
    'subcategories': [
      {
        'id': 'accessories',
        'minimumImages': 2,
        'subcategories': [
          {'id': 'flash-drives', 'minimumImages': 1},
          {'id': 'adapters'},
        ],
      },
    ],
  },
  {
    'id': 'jobs',
    'subcategories': [
      {'id': 'sales-job'},
    ],
  },
  {
    'id': 'vehicles',
    'subcategories': [
      {'id': 'cars'},
    ],
  },
  {
    'id': 'properties',
    'subcategories': [
      {'id': 'apartment'},
    ],
  },
];

const oldAccount = MarketUser(
  id: 'old',
  name: 'Old',
  email: 'old@example.test',
);
const newAccount = MarketUser(
  id: 'new',
  name: 'New',
  email: 'new@example.test',
);

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test(
    'every canonical web category photo maps exactly to a unique native photo',
    () {
      final registry =
          jsonDecode(
                File(
                  '../src/components/categories/category-photos.json',
                ).readAsStringSync(),
              )
              as Map;
      expect(categoryPhotoSources.length, registry.length);
      for (final entry in registry.entries) {
        final source = (entry.value as Map)['src'] as String;
        expect(categoryPhotoSources[entry.key], source);
        final url = Uri.parse(categoryPhotoUrl(entry.key as String)!);
        expect(url.scheme, 'https');
        expect([
          'marketlift.com.br',
          'assets.marketlift.com.br',
        ], contains(url.host));
      }
      expect(categoryPhotoSources.values.toSet().length, registry.length);
      expect(categoryPhotoUrl('unknown-category'), isNull);
    },
  );

  test('photo counts inherit nearest category and root-specific maximum', () {
    final policy = {'minListingImages': 4, 'maxListingImages': 8};
    ListingPhotoLimits limits(String id) =>
        listingPhotoLimits(categoryFixture, id, policy);
    expect(limits('flash-drives').minimum, 1);
    expect(limits('adapters').minimum, 2);
    expect(limits('sales-job').accepts(0), isTrue);
    expect(limits('cars').maximum, 10);
    expect(limits('apartment').maximum, 7);
    expect(limits('electronics').minimum, 4);
    expect(limits('electronics').maximum, 8);
    expect(limits('electronics').accepts(3), isFalse);
  });

  test(
    'repository loads nested minimums and publishes text-first listings without upload',
    () async {
      final api = ReliabilityApi();
      final repo = MarketliftRepository(api);
      await repo.capabilities();
      await repo.categories();
      expect(RegExp('subcategories').allMatches(api.queries.single).length, 3);
      expect(repo.photoLimits('flash-drives').minimum, 1);
      final listing = await repo.publish(
        title: 'Sales position',
        description: 'A real open position',
        price: 0,
        priceOptional: true,
        category: 'sales-job',
        city: 'São Paulo',
        state: 'SP',
        photos: [],
      );
      expect(listing.id, 'listing');
      expect(api.listingInput!['price'], isNull);
      expect(api.listingInput!.containsKey('imageUploadIds'), isFalse);
    },
  );

  test('save rollback cannot overwrite a new session', () async {
    final api = ReliabilityApi()
      ..saveResponse = Completer<Map<String, dynamic>>();
    final app = MarketliftState(api: api, googleIdentityProvider: NoGoogle())
      ..account = oldAccount;
    final listing = MarketListing.fromJson({'id': 'shared'});
    final operation = app.toggleSave(listing);
    final failed = expectLater(operation, throwsA(isA<MarketliftFailure>()));
    expect(app.savedIds, contains('shared'));
    await app.signOut();
    await app.verified(newAccount);
    app.savedIds.add('shared');
    api.saveResponse!.completeError(MarketliftFailure('old request failed'));
    await failed;
    expect(app.savedIds, contains('shared'));
    app.dispose();
  });

  test('late seller activation cannot restore signed-out account', () async {
    final api = ReliabilityApi()
      ..activationResponse = Completer<Map<String, dynamic>>();
    final app = MarketliftState(api: api, googleIdentityProvider: NoGoogle())
      ..account = oldAccount;
    final operation = app.activateSelling();
    await app.signOut();
    api.activationResponse!.complete({
      'activateSelling': {'id': 'seller'},
    });
    await operation;
    expect(app.signedIn, isFalse);
    app.dispose();
  });

  test('late HTTP session cookie cannot survive logout generation', () async {
    FlutterSecureStorage.setMockInitialValues({});
    final seen = Completer<void>();
    final release = Completer<void>();
    final client = Dio();
    client.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          seen.complete();
          await release.future;
          handler.resolve(
            Response(
              requestOptions: options,
              data: <String, dynamic>{},
              headers: Headers.fromMap({
                'set-cookie': ['s1=old-secret; Secure; HttpOnly'],
              }),
              statusCode: 200,
            ),
          );
        },
      ),
    );
    final api = MarketliftApi(client: client);
    final request = api.get('/late');
    final failure = expectLater(request, throwsA(isA<MarketliftFailure>()));
    await seen.future;
    await api.clearSession();
    release.complete();
    await failure;
    expect(api.cookieHeader, isEmpty);
    final reloaded = MarketliftApi();
    await reloaded.initialize();
    expect(reloaded.cookieHeader, isEmpty);
  });
  testWidgets(
    'order progress is opt-in and excludes seller or stale positions',
    (tester) async {
      final api = ReliabilityApi()
        ..progress = {
          'order_id': 'order',
          'state': 'out_for_delivery',
          'latest_location': {
            'latitude': -23.5,
            'longitude': -46.6,
            'recorded_at': DateTime.now()
                .subtract(const Duration(seconds: 30))
                .toIso8601String(),
          },
        };
      final app = MarketliftState(api: api, googleIdentityProvider: NoGoogle())
        ..account = oldAccount
        ..language = 'en';
      Future<void> panel(bool seller) async {
        await tester.pumpWidget(
          ChangeNotifierProvider.value(
            value: app,
            child: MaterialApp(
              home: Scaffold(
                body: DeliveryProgressPanel(
                  key: ValueKey(seller),
                  orderId: 'order',
                  seller: seller,
                ),
              ),
            ),
          ),
        );
      }

      await panel(false);
      expect(api.progressRequested, isFalse);
      await tester.tap(find.text('Track delivery'));
      await tester.pumpAndSettle();
      expect(find.text('Out for delivery'), findsOneWidget);
      expect(find.text('View on map'), findsOneWidget);
      await panel(true);
      await tester.tap(find.text('Track delivery'));
      await tester.pumpAndSettle();
      expect(find.text('Out for delivery'), findsOneWidget);
      expect(find.text('View on map'), findsNothing);
      api.progress!['latest_location']['recorded_at'] = DateTime.now()
          .subtract(const Duration(minutes: 6))
          .toIso8601String();
      await panel(false);
      await tester.tap(find.text('Track delivery'));
      await tester.pumpAndSettle();
      expect(find.text('View on map'), findsNothing);
      api.progress = null;
      await tester.tap(find.text('Track delivery'));
      await tester.pumpAndSettle();
      expect(
        find.text('Delivery tracking is unavailable. Try again later.'),
        findsOneWidget,
      );
      await tester.pumpWidget(const SizedBox());
      app.dispose();
    },
  );
  test(
    'startup readiness does not wait for saved listings network response',
    () async {
      final api = ReliabilityApi()
        ..savedRefresh = Completer<Map<String, dynamic>>();
      final app = MarketliftState(api: api, googleIdentityProvider: NoGoogle());
      await app.initialize();
      expect(app.ready, isTrue);
      expect(app.account?.id, 'old');
      expect(api.savedRefresh!.isCompleted, isFalse);
      api.savedRefresh!.complete({'mySavedListings': []});
      await Future<void>.delayed(Duration.zero);
      app.dispose();
    },
  );

  testWidgets('startup always displays an accessible loading screen', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    final app = MarketliftState(
      api: ReliabilityApi(),
      googleIdentityProvider: NoGoogle(),
    )..language = 'en';
    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: app,
        child: const MarketliftStartup(),
      ),
    );
    expect(find.bySemanticsLabel('Loading Marketlift'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    semantics.dispose();
    app.dispose();
  });

  testWidgets('reselecting current market returns instead of freezing', (
    tester,
  ) async {
    final app =
        MarketliftState(
            api: ReliabilityApi(),
            googleIdentityProvider: NoGoogle(),
          )
          ..markets = [
            {'countryCode': 'BR', 'countryName': 'Brazil', 'currency': 'BRL'},
          ];
    final router = GoRouter(
      initialLocation: '/markets',
      routes: [
        GoRoute(
          path: '/',
          builder: (_, _) => const Scaffold(body: Text('Marketplace home')),
        ),
        GoRoute(path: '/markets', builder: (_, _) => const MarketsScreen()),
      ],
    );
    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: app,
        child: MaterialApp.router(routerConfig: router),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Brazil'));
    await tester.pumpAndSettle();
    expect(find.text('Marketplace home'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    router.dispose();
    app.dispose();
  });
}
