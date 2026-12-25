import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:marketlift_mobile/core/marketlift_api.dart';
import 'package:marketlift_mobile/core/marketlift_state.dart';
import 'package:marketlift_mobile/models/market_models.dart';
import 'package:marketlift_mobile/screens/checkout.dart';
import 'package:marketlift_mobile/screens/selling.dart';

class MarketFlowApi extends MarketliftApi {
  MarketFlowApi(this.listingCountry);
  final String listingCountry;
  final locationRequests = <Map<String, dynamic>>[];
  Map<String, dynamic>? submittedListing;
  @override
  Future<Map<String, dynamic>> get(
    String path, {
    Map<String, dynamic>? query,
  }) async {
    locationRequests.add(Map.of(query ?? {}));
    if (path.contains('/states/'))
      return {
        'states': [
          {'code': 'SP', 'name': 'São Paulo'},
        ],
      };
    return {'cities': []};
  }

  Map<String, dynamic> get owned => {
    'id': 'owned',
    'slug': 'phone',
    'title': 'Existing phone',
    'description': 'A phone with original accessories',
    'price': 100,
    'category': 'electronics',
    'images': ['', '', ''],
    'attributes': {},
    'location': {
      'countryCode': listingCountry,
      'state': listingCountry == 'GH' ? 'Greater Accra' : 'São Paulo',
      'stateCode': listingCountry == 'GH' ? 'AA' : 'SP',
      'city': listingCountry == 'GH' ? 'Accra' : 'São Paulo',
      'district': listingCountry == 'GH' ? 'Osu' : 'Brooklin',
    },
  };
  @override
  Future<Map<String, dynamic>> graphql(
    String document, [
    Map<String, dynamic> variables = const {},
  ]) async {
    if (document.contains('MobileListingCommerce'))
      return {
        'listingCommerce': {
          'currency': listingCountry == 'GH' ? 'GHS' : 'BRL',
          'checkoutEnabled': true,
          'fulfillmentMethods': ['shipping'],
          'stockQuantity': 1,
        },
      };
    if (document.contains('MobileCheckoutQuote'))
      return {
        'commerceCheckoutQuote': {
          'totalCents': 10000,
          'currency': listingCountry == 'GH' ? 'GHS' : 'BRL',
        },
      };
    if (document.contains('MobileCategories'))
      return {
        'categories': [
          {
            'id': 'electronics',
            'name': 'Electronics',
            'active': true,
            'subcategories': [],
          },
        ],
      };
    if (document.contains('myListings'))
      return {
        'myListings': [owned],
      };
    if (document.contains('MobileCategory('))
      return {
        'category': {
          'id': 'electronics',
          'fields': [],
          'pricing': {'mode': 'required'},
          'condition': {'enabled': false},
        },
      };
    if (document.contains('MobileEdit')) {
      submittedListing = Map<String, dynamic>.from(variables['input'] as Map);
      return {'updateListing': owned};
    }
    return {};
  }
}

class RetiredListingApi extends MarketFlowApi {
  RetiredListingApi({required this.retiredCategory}) : super('BR');
  final bool retiredCategory;

  @override
  Map<String, dynamic> get owned => {
    ...super.owned,
    'category': retiredCategory ? 'retired' : 'electronics',
    'condition': 'historical-condition',
  };

  @override
  Future<Map<String, dynamic>> graphql(
    String document, [
    Map<String, dynamic> variables = const {},
  ]) async {
    if (document.contains('MobileCategory(')) {
      return {
        'category': {
          'id': variables['id'],
          'fields': [],
          'pricing': {'mode': 'required'},
          'condition': {
            'enabled': true,
            'required': true,
            'options': ['new', 'used'],
          },
        },
      };
    }
    return super.graphql(document, variables);
  }
}

void main() {
  final buyer = MarketUser(
    id: 'buyer',
    name: 'Buyer',
    email: 'buyer@example.test',
    sellerId: 'seller',
  );
  Future<MarketliftState> checkout(WidgetTester tester, String country) async {
    final state = MarketliftState(api: MarketFlowApi(country))..account = buyer;
    // Deliberately browse the opposite country to catch accidental UI coupling.
    state.repository.countryCode = country == 'GH' ? 'BR' : 'GH';
    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: state,
        child: const MaterialApp(home: CheckoutScreen(listingId: 'owned')),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Envio'));
    await tester.pumpAndSettle();
    return state;
  }

  Future<void> address(WidgetTester tester, String field, String value) async {
    final finder = find.byKey(ValueKey('checkout-address-$field'));
    await tester.ensureVisible(finder);
    await tester.enterText(finder, value);
    await tester.pump();
  }

  Future<void> continueCheckout(WidgetTester tester) async {
    final button = find.widgetWithText(FilledButton, 'Continuar ao pagamento');
    await tester.scrollUntilVisible(
      button,
      400,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(button);
    await tester.pumpAndSettle();
  }

  testWidgets(
    'Ghana delivery accepts a region with no building number or Brazilian CEP',
    (tester) async {
      final state = await checkout(tester, 'GH');
      for (final entry in {
        'street': 'Oxford Street',
        'district': 'Osu',
        'city': 'Accra',
        'state': 'Greater Accra',
      }.entries) {
        await address(tester, entry.key, entry.value);
      }
      await continueCheckout(tester);
      expect(find.text('Continue to secure payment?'), findsOneWidget);
      expect(find.text('Enter an eight-digit CEP'), findsNothing);
      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();
      await tester.pumpWidget(const SizedBox());
      state.dispose();
    },
  );
  testWidgets('Brazil delivery still requires its number and eight-digit CEP', (
    tester,
  ) async {
    final state = await checkout(tester, 'BR');
    for (final entry in {
      'street': 'Paulista',
      'number': '10',
      'district': 'Bela Vista',
      'city': 'São Paulo',
      'state': 'SP',
      'zipCode': '12345',
    }.entries) {
      await address(tester, entry.key, entry.value);
    }
    await continueCheckout(tester);
    expect(find.text('Continue to secure payment?'), findsNothing);
    expect(find.text('Enter an eight-digit CEP'), findsOneWidget);
    await address(tester, 'zipCode', '01311-000');
    await continueCheckout(tester);
    expect(find.text('Continue to secure payment?'), findsOneWidget);
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    await tester.pumpWidget(const SizedBox());
    state.dispose();
  });
  for (final country in ['BR', 'GH']) {
    testWidgets(
      'editing a $country listing preserves its location after switching browsing market',
      (tester) async {
        final api = MarketFlowApi(country);
        final state = MarketliftState(api: api)..account = buyer;
        state.repository.countryCode = country == 'BR' ? 'GH' : 'BR';
        final router = GoRouter(
          initialLocation: '/edit',
          routes: [
            GoRoute(
              path: '/edit',
              builder: (_, _) => const CreateListingScreen(listingId: 'owned'),
            ),
            GoRoute(
              path: '/listing/:slug',
              builder: (_, _) => const Scaffold(body: Text('Saved listing')),
            ),
          ],
        );
        await tester.pumpWidget(
          ChangeNotifierProvider.value(
            value: state,
            child: MaterialApp.router(routerConfig: router),
          ),
        );
        await tester.pumpAndSettle();
        expect(
          find.text('Preço (${country == 'BR' ? 'BRL' : 'GHS'})'),
          findsOneWidget,
        );
        expect(
          api.locationRequests,
          everyElement(containsPair('countryCode', country)),
        );
        // Change content only; no replacement photos or new location selection.
        await tester.enterText(
          find.byType(TextFormField).first,
          'Updated phone title',
        );
        final save = find.widgetWithText(FilledButton, 'Salvar alterações');
        await tester.scrollUntilVisible(
          save,
          500,
          scrollable: find.byType(Scrollable).first,
        );
        await tester.tap(save);
        await tester.pumpAndSettle();
        expect(find.text('Saved listing'), findsOneWidget);
        expect(api.submittedListing, containsPair('countryCode', country));
        for (final key in ['state', 'stateCode', 'city', 'district']) {
          expect(
            api.submittedListing![key],
            (api.owned['location'] as Map)[key],
            reason: key,
          );
        }
        expect(api.submittedListing!['title'], 'Updated phone title');
        expect(api.submittedListing!.containsKey('imageUploadIds'), isFalse);
        expect(state.repository.countryCode, country == 'BR' ? 'GH' : 'BR');
        await tester.pumpWidget(const SizedBox());
        router.dispose();
        state.dispose();
      },
    );
  }
  for (final retiredCategory in [false, true]) {
    testWidgets(
      'historical listing fields do not crash when category or condition is retired: $retiredCategory',
      (tester) async {
        final state = MarketliftState(
          api: RetiredListingApi(retiredCategory: retiredCategory),
        )..account = buyer;
        await tester.pumpWidget(
          ChangeNotifierProvider.value(
            value: state,
            child: const MaterialApp(
              home: CreateListingScreen(listingId: 'owned'),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
        expect(find.text('Categoria'), findsOneWidget);
        await tester.pumpWidget(const SizedBox());
        state.dispose();
      },
    );
  }
}
