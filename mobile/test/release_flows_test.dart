import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:marketlift_mobile/core/marketlift_api.dart';
import 'package:marketlift_mobile/core/marketlift_state.dart';
import 'package:marketlift_mobile/core/payment_links.dart';
import 'package:marketlift_mobile/data/marketlift_repository.dart';
import 'package:marketlift_mobile/models/market_models.dart';
import 'package:marketlift_mobile/screens/account_management.dart';
import 'package:marketlift_mobile/screens/auth_account.dart';
import 'package:marketlift_mobile/screens/category_attributes.dart';

class RecordingApi extends MarketliftApi {
  final calls = <Map<String, dynamic>>[];
  Map<String, dynamic> result = {};
  Completer<Map<String, dynamic>>? pending;
  @override
  Future<Map<String, dynamic>> graphql(
    String document, [
    Map<String, dynamic> variables = const {},
  ]) async {
    calls.add({'query': document, 'variables': variables});
    return pending == null ? result : pending!.future;
  }

  @override
  Future<Map<String, dynamic>> get(
    String path, {
    Map<String, dynamic>? query,
  }) async {
    calls.add({'path': path, 'query': query});
    return result;
  }

  @override
  Future<Map<String, dynamic>> post(
    String path,
    Map<String, dynamic> payload,
  ) async {
    calls.add({'path': path, 'payload': payload});
    return result;
  }
}

void main() {
  test('listing checkout links are restricted to the listing market', () {
    final paystack = Uri.parse('https://checkout.paystack.com/abc');
    final stripe = Uri.parse('https://checkout.stripe.com/c/pay/test');
    expect(isListingCheckoutLink(paystack, 'GH'), isTrue);
    expect(isListingCheckoutLink(stripe, 'BR'), isTrue);
    expect(isListingCheckoutLink(stripe, 'GH'), isFalse);
    expect(isListingCheckoutLink(paystack, 'BR'), isFalse);
    expect(isListingCheckoutLink(paystack, 'XX'), isFalse);
    expect(
      isListingCheckoutLink(Uri.parse('https://paystack.com/abc'), 'GH'),
      isFalse,
    );
    expect(
      isListingCheckoutLink(
        Uri.parse('https://user@checkout.paystack.com/abc'),
        'GH',
      ),
      isFalse,
    );
  });
  test(
    'hosted payments reject arbitrary hosts, insecure URLs and credentials',
    () {
      for (final url in [
        'https://checkout.stripe.com/c/pay/test',
        'https://checkout.paystack.com/abc',
      ]) {
        expect(isPaymentLink(Uri.parse(url)), isTrue);
      }
      for (final url in [
        'http://checkout.stripe.com/a',
        'https://checkout.stripe.com.evil.test/a',
        'https://user@checkout.stripe.com/a',
        'javascript:alert(1)',
        'https://checkout.stripe.com:444/a',
        'https://evil.test',
      ]) {
        expect(isPaymentLink(Uri.parse(url)), isFalse, reason: url);
      }
    },
  );
  test(
    'permanent erasure calls the erasure mutation, preserving exact confirmation',
    () async {
      final api = RecordingApi();
      await MarketliftRepository(
        api,
      ).requestDeletion('DELETE', 'test-password');
      expect(api.calls.single['query'], contains('requestMyAccountDeletion'));
      expect(api.calls.single['query'], isNot(contains('closeMyAccount')));
      expect(api.calls.single['variables'], {
        'confirmation': 'DELETE',
        'password': 'test-password',
      });
    },
  );
  test('market selection drives search and registration country', () async {
    final api = RecordingApi();
    final repo = MarketliftRepository(api)..countryCode = 'GH';
    await repo.search(q: 'Phone');
    expect(api.calls.last['query']['countryCode'], 'GH');
    await repo.register(
      'Buyer',
      'buyer@example.test',
      '+233000000000',
      'test-password',
    );
    expect(api.calls.last['payload']['countryCode'], 'GH');
    await repo.recent();
    expect(api.calls.last['query'], contains('countryCode: "GH"'));
  });
  test(
    'identity submission includes consent and current country identity contract',
    () async {
      final api = RecordingApi();
      final repo = MarketliftRepository(api)
        ..countryCode = 'GH'
        ..market = {'identityKey': 'ghana_card'};
      await repo.submitSellerVerification(
        name: 'Test User',
        cpf: 'GHA-000000000-0',
        birthDate: '1990-01-01',
      );
      expect(
        api.calls.single['variables']['input'],
        containsPair('consent', true),
      );
      expect(
        api.calls.single['variables']['input'],
        containsPair('identityNumber', 'GHA-000000000-0'),
      );
      expect(
        api.calls.single['variables']['input'],
        containsPair('countryCode', 'GH'),
      );
    },
  );
  test(
    'existing listing edits preserve media by omitting an empty upload replacement',
    () async {
      final api = RecordingApi()
        ..result = {
          'updateListing': {'id': 'listing', 'slug': 'phone'},
        };
      final listing = await MarketliftRepository(api).publish(
        listingId: 'listing',
        listingCountryCode: 'BR',
        existingImageCount: 3,
        title: 'Phone',
        description: 'A used phone',
        price: 10,
        category: 'electronics',
        city: 'São Paulo',
        state: 'SP',
        photos: [],
        attributes: {'brand': 'example'},
      );
      expect(listing.id, 'listing');
      expect(api.calls.single['query'], contains('updateListing'));
      final input = api.calls.single['variables']['input'] as Map;
      expect(input.containsKey('imageUploadIds'), isFalse);
      expect(input['attributes'], {'brand': 'example'});
    },
  );
  test('conversation model preserves report target and block state', () {
    final conversation = MarketConversation.fromJson({
      'id': 'thread',
      'participant': {'id': 'other', 'name': 'Other'},
      'blocked': true,
    });
    expect(conversation.blocked, isTrue);
    expect(conversation.participantId, 'other');
  });
  test(
    'listing prices retain their own currency across marketplace changes',
    () {
      final listing = MarketListing.fromJson({
        'id': 'phone',
        'price': 10,
        'location': {'countryCode': 'GH'},
      });
      expect(listing.formattedPrice, contains('GHS'));
      expect(listing.formattedPrice, isNot(contains('R\$')));
    },
  );
  testWidgets('deletion requires the exact confirmation before sending', (
    tester,
  ) async {
    final api = RecordingApi();
    final state = MarketliftState(api: api);
    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: state,
        child: const MaterialApp(home: DeleteAccountScreen()),
      ),
    );
    await tester.tap(find.text('Solicitar exclusão permanente'));
    await tester.pump();
    expect(api.calls, isEmpty);
    expect(find.text('Digite DELETE / Type DELETE'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    state.dispose();
  });
  test(
    'a late saved-listing response cannot cross account boundaries',
    () async {
      final api = RecordingApi()..pending = Completer<Map<String, dynamic>>();
      final state = MarketliftState(api: api)
        ..account = const MarketUser(
          id: 'a',
          name: 'A',
          email: 'a@example.test',
        );
      final refresh = state.refreshSaved();
      state.account = const MarketUser(
        id: 'b',
        name: 'B',
        email: 'b@example.test',
      );
      api.pending!.complete({
        'mySavedListings': [
          {'id': 'private-to-a'},
        ],
      });
      await refresh;
      expect(state.savedIds, isEmpty);
      state.dispose();
    },
  );
  testWidgets('guest preferences render without a session', (tester) async {
    final state = MarketliftState();
    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: state,
        child: const MaterialApp(home: PreferencesScreen()),
      ),
    );
    await tester.pump();
    expect(find.text('Language / Idioma'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox());
    state.dispose();
  });
  testWidgets('forms keep one request in flight and display server failures', (
    tester,
  ) async {
    final state = MarketliftState();
    final pending = Completer<void>();
    int calls = 0;
    await tester.pumpWidget(
      ChangeNotifierProvider.value(
        value: state,
        child: MaterialApp(
          home: ActionForm(
            title: 'Test',
            fields: const ['subject'],
            validators: {'subject': requiredText},
            submit: (_) {
              calls++;
              return pending.future;
            },
          ),
        ),
      ),
    );
    await tester.enterText(find.byType(TextFormField), 'Support subject');
    await tester.tap(find.text('Salvar'));
    await tester.pump();
    expect(calls, 1);
    expect(
      tester.widget<FilledButton>(find.byType(FilledButton)).onPressed,
      isNull,
    );
    pending.completeError(MarketliftFailure('Please retry'));
    await tester.pump();
    await tester.pump();
    expect(find.text('Please retry'), findsOneWidget);
    expect(
      tester.widget<FilledButton>(find.byType(FilledButton)).onPressed,
      isNotNull,
    );
    await tester.pumpWidget(const SizedBox());
    state.dispose();
  });
  testWidgets(
    'editable custom category attributes retain existing values without form assertions',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Form(
              child: DynamicCategoryFields(
                categoryId: 'electronics',
                fields: const [
                  {
                    'id': 'brand',
                    'label': 'Brand',
                    'type': 'select',
                    'allowCustomValue': true,
                    'required': true,
                    'options': [],
                  },
                ],
                repository: MarketliftRepository(RecordingApi()),
                initial: const {'brand': 'Existing brand'},
                onChanged: (_) {},
              ),
            ),
          ),
        ),
      );
      await tester.pump();
      await tester.pump();
      expect(tester.takeException(), isNull);
      expect(find.text('Existing brand'), findsOneWidget);
    },
  );
}
