import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:marketlift_mobile/core/marketlift_api.dart';
import 'package:marketlift_mobile/core/marketlift_state.dart';
import 'package:marketlift_mobile/data/marketlift_repository.dart';
import 'package:marketlift_mobile/models/market_models.dart';
import 'package:marketlift_mobile/screens/seller_profile.dart';
import 'package:marketlift_mobile/screens/selling.dart';
import 'package:provider/provider.dart';

const sellerId = '33333333-3333-4333-8333-333333333333';

class CatalogApi extends MarketliftApi {
  final calls = <Map<String, dynamic>>[];
  int? failOffset;
  int published = 14;

  Map<String, dynamic> item(int i, {String status = 'published'}) => {
    'id': 'listing-$i',
    'slug': 'listing-$i',
    'title': 'Catalog item $i',
    'price': 10,
    'images': <String>[],
    'seller': {'id': sellerId, 'name': 'Large store'},
    'status': status,
  };

  @override
  Future<Map<String, dynamic>> graphql(
    String document, [
    Map<String, dynamic> variables = const {},
  ]) async {
    calls.add({'query': document, 'variables': variables});
    if (document.contains('MobilePublicSeller')) {
      final offset = variables['offset'] as int? ?? 0;
      final limit = variables['limit'] as int;
      if (variables['id'] != sellerId ||
          !document.contains('sort: "newest"') ||
          limit != sellerListingPageSize + 1) {
        throw StateError('Bad seller paging request');
      }
      if (offset == failOffset) {
        failOffset = null;
        throw MarketliftFailure('Temporary network error');
      }
      final rows = [
        for (var i = offset + 1; i <= offset + limit && i <= 600; i++) item(i),
      ];
      if (document.contains('MobilePublicSellerListings')) {
        return {'listings': rows};
      }
      return {
        'seller': {
          'id': sellerId,
          'name': 'Large store',
          'rating': 0,
          'reviews': 0,
        },
        'listings': rows,
        'sellerReviews': [],
      };
    }
    if (document.contains('MobileMine')) {
      return {
        'myListings': [
          // The sixteenth slot is a draft; successful publishing of the 15th
          // is controlled exclusively by the server, not an app-side cap.
          item(15, status: published >= 15 ? 'published' : 'draft'),
          item(16, status: 'draft'),
        ],
      };
    }
    if (document.contains('publishListing')) {
      if (published >= 15) {
        throw MarketliftFailure('Your Free plan allows 15 active listings.');
      }
      published++;
      return {
        'publishListing': {'id': variables['id'], 'status': 'published'},
      };
    }
    return {};
  }
}

Future<void> showStore(WidgetTester tester, MarketliftState app) async {
  await tester.pumpWidget(
    ChangeNotifierProvider.value(
      value: app,
      child: const MaterialApp(home: SellerProfileScreen(id: sellerId)),
    ),
  );
  await tester.pumpAndSettle();
}

Future<void> reach(WidgetTester tester, Finder finder) async {
  await tester.scrollUntilVisible(
    finder,
    400,
    scrollable: find.byType(Scrollable).first,
  );
  await tester.pumpAndSettle();
}

void main() {
  test(
    'bounded seller-scoped API pages reach the end of a 600 item catalog',
    () async {
      final api = CatalogApi();
      final repo = MarketliftRepository(api);
      final profile = await repo.publicSeller(sellerId);
      expect(listOfObjects(profile['listings']).length, 25);
      expect(
        textOf(listOfObjects(profile['listings']).last['id']),
        'listing-25',
      );
      final last = await repo.publicSellerListings(sellerId, offset: 576);
      expect(last.length, 24);
      expect(last.first['id'], 'listing-577');
      expect(last.last['id'], 'listing-600');
      expect(api.calls.last['variables'], {
        'id': sellerId,
        'offset': 576,
        'limit': 25,
      });
      expect(
        () => repo.publicSellerListings(sellerId, offset: -1),
        throwsArgumentError,
      );
    },
  );

  for (final language in ['en', 'pt']) {
    testWidgets('storefront has bounded accessible pages in $language', (
      tester,
    ) async {
      final api = CatalogApi();
      final app = MarketliftState(api: api)..language = language;
      await showStore(tester, app);
      expect(find.text('Catalog item 1'), findsOneWidget);
      expect(find.text('Catalog item 25'), findsNothing);
      final next = find.text(
        language == 'pt' ? 'Próximos anúncios' : 'Next listings',
      );
      final previous = find.text(
        language == 'pt' ? 'Anúncios anteriores' : 'Previous listings',
      );
      await reach(tester, next);
      await tester.tap(next);
      await tester.pumpAndSettle();
      expect(api.calls.last['variables'], {
        'id': sellerId,
        'offset': 24,
        'limit': 25,
      });
      expect(find.text('Catalog item 1'), findsNothing);
      expect(find.text('Catalog item 25'), findsOneWidget);
      expect(find.text('Catalog item 49'), findsNothing);
      await reach(tester, previous);
      await tester.tap(previous);
      await tester.pumpAndSettle();
      expect(find.text('Catalog item 1'), findsOneWidget);
      await tester.pumpWidget(const SizedBox());
      app.dispose();
    });
  }

  testWidgets(
    'seller management follows authoritative publish acceptance and rejection',
    (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(1000, 1600);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final api = CatalogApi();
      final app = MarketliftState(api: api)
        ..language = 'en'
        ..account = const MarketUser(
          id: 'owner',
          name: 'Owner',
          email: 'owner@example.test',
          sellerId: sellerId,
        );
      await tester.pumpWidget(
        ChangeNotifierProvider.value(
          value: app,
          child: const MaterialApp(
            home: Scaffold(body: SellerDashboardScreen()),
          ),
        ),
      );
      await tester.pumpAndSettle();
      // Authoritative re-publish of a draft reaches slot 15 despite old
      // Free=5 history. A further publish fails without local inference.
      final first = find.widgetWithText(Card, 'Catalog item 15');
      final publishFirst = find.descendant(
        of: first,
        matching: find.text('Publish'),
      );
      await tester.ensureVisible(publishFirst);
      await tester.tap(publishFirst);
      await tester.pumpAndSettle();
      expect(api.published, 15);
      expect(api.calls.last['query'], contains('MobileMine'));
      // The refreshed list temporarily shows its loading panel, which may
      // clamp the scroll offset. Bring the refreshed row back into view.
      final pauseFirst = find.descendant(
        of: first,
        matching: find.text('Pause'),
      );
      expect(pauseFirst, findsOneWidget);
      final second = find.widgetWithText(Card, 'Catalog item 16');
      final publishSecond = find.descendant(
        of: second,
        matching: find.text('Publish'),
      );
      await tester.ensureVisible(publishSecond);
      await tester.tap(publishSecond);
      await tester.pumpAndSettle();
      expect(
        find.text('Your Free plan allows 15 active listings.'),
        findsOneWidget,
      );
      expect(api.published, 15);
      expect(publishSecond, findsOneWidget);
      await tester.pumpWidget(const SizedBox());
      app.dispose();
    },
  );
}
