import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:marketlift_mobile/core/marketlift_api.dart';
import 'package:marketlift_mobile/core/marketlift_state.dart';
import 'package:marketlift_mobile/core/native_google_auth.dart';
import 'package:marketlift_mobile/data/marketlift_repository.dart';
import 'package:marketlift_mobile/screens/google_sign_in_button.dart';

class GoogleTestApi extends MarketliftApi {
  Map<String, dynamic> config = {
    'enabled': true,
    'serverClientId': 'web-client.apps.googleusercontent.com',
  };
  Map<String, dynamic> response = {
    'authenticated': true,
    'user': {'id': 'buyer', 'name': 'Buyer', 'email': 'buyer@gmail.com'},
  };
  final posts = <Map<String, dynamic>>[];
  Object? error;
  @override
  Future<Map<String, dynamic>> get(
    String path, {
    Map<String, dynamic>? query,
  }) async => config;
  @override
  Future<Map<String, dynamic>> post(
    String path,
    Map<String, dynamic> payload,
  ) async {
    posts.add({'path': path, 'payload': payload});
    if (error != null) throw error!;
    return response;
  }

  @override
  Future<Map<String, dynamic>> graphql(
    String document, [
    Map<String, dynamic> variables = const {},
  ]) async => {'mySavedListings': []};
  @override
  Future<void> clearSession() async {}
}

class GoogleTestIdentity implements GoogleIdentityProvider {
  @override
  bool supported = true;
  String? token = 'google-id-token';
  String? serverClientId;
  int calls = 0;
  int logouts = 0;
  Completer<String?>? pending;
  @override
  Future<String?> authenticate(String id) async {
    calls++;
    serverClientId = id;
    return pending == null ? token : pending!.future;
  }

  @override
  Future<void> signOut() async {
    logouts++;
  }
}

void main() {
  test(
    'Google identity token is exchanged for the normal backend user and country',
    () async {
      final api = GoogleTestApi();
      final provider = GoogleTestIdentity();
      final repo = MarketliftRepository(api)..countryCode = 'BR';
      final result = await NativeGoogleAuth(repo, provider).signIn();
      expect(provider.serverClientId, 'web-client.apps.googleusercontent.com');
      expect(api.posts.single, {
        'path': '/api/v1/auth/google/native/',
        'payload': {
          'idToken': 'google-id-token',
          'terms': true,
          'countryCode': 'BR',
        },
      });
      expect(result.user?.id, 'buyer');
    },
  );
  test(
    'provider cancellation never posts a token or creates a session',
    () async {
      final api = GoogleTestApi();
      final provider = GoogleTestIdentity()..token = null;
      final result = await NativeGoogleAuth(
        MarketliftRepository(api),
        provider,
      ).signIn();
      expect(result.canceled, isTrue);
      expect(api.posts, isEmpty);
      expect(result.user, isNull);
    },
  );
  test('disabled configuration does not open Google sign-in', () async {
    final api = GoogleTestApi()..config = {'enabled': false};
    final provider = GoogleTestIdentity();
    await expectLater(
      NativeGoogleAuth(MarketliftRepository(api), provider).signIn(),
      throwsA(isA<MarketliftFailure>()),
    );
    expect(provider.calls, 0);
    expect(api.posts, isEmpty);
  });
  test('unsupported platforms do not offer native Android sign-in', () async {
    final auth = NativeGoogleAuth(
      MarketliftRepository(GoogleTestApi()),
      GoogleTestIdentity()..supported = false,
    );
    expect((await auth.status())['enabled'], isFalse);
  });
  test('email challenge does not mark the account signed in', () async {
    final api = GoogleTestApi()
      ..response = {
        'authenticated': false,
        'requiresVerification': true,
        'id': 'pending',
      };
    final state = MarketliftState(
      api: api,
      googleIdentityProvider: GoogleTestIdentity(),
    );
    final result = await state.signInWithGoogle();
    expect(result.verificationId, 'pending');
    expect(state.account, isNull);
    state.dispose();
  });
  test(
    'Google result establishes Marketlift state and logout clears Google provider state',
    () async {
      final api = GoogleTestApi();
      final provider = GoogleTestIdentity();
      final state = MarketliftState(api: api, googleIdentityProvider: provider);
      await state.signInWithGoogle();
      expect(state.account?.id, 'buyer');
      await state.signOut();
      expect(state.account, isNull);
      expect(provider.logouts, 1);
      state.dispose();
    },
  );
  test(
    'one exchange stays in flight and failure permits a fresh attempt',
    () async {
      final api = GoogleTestApi();
      final provider = GoogleTestIdentity()..pending = Completer<String?>();
      final auth = NativeGoogleAuth(MarketliftRepository(api), provider);
      final first = auth.signIn();
      await Future<void>.delayed(Duration.zero);
      await expectLater(auth.signIn(), throwsA(isA<MarketliftFailure>()));
      provider.pending!.complete(null);
      await first;
      provider.pending = null;
      api.error = MarketliftFailure('Provider unavailable');
      await expectLater(auth.signIn(), throwsA(isA<MarketliftFailure>()));
      api.error = null;
      expect((await auth.signIn()).user?.id, 'buyer');
    },
  );
  test(
    'malformed backend success is never treated as authentication',
    () async {
      final api = GoogleTestApi()
        ..response = {'authenticated': true, 'user': {}};
      await expectLater(
        NativeGoogleAuth(
          MarketliftRepository(api),
          GoogleTestIdentity(),
        ).signIn(),
        throwsA(isA<MarketliftFailure>()),
      );
    },
  );
  test(
    'password and Google exchanges cannot race Marketlift session state',
    () async {
      final api = GoogleTestApi();
      final provider = GoogleTestIdentity()..pending = Completer<String?>();
      final state = MarketliftState(api: api, googleIdentityProvider: provider);
      final pending = state.signInWithGoogle();
      await Future<void>.delayed(Duration.zero);
      expect(state.authenticating, isTrue);
      await expectLater(
        state.signIn('buyer@example.test', 'password'),
        throwsA(isA<MarketliftFailure>()),
      );
      expect(api.posts, isEmpty);
      provider.pending!.complete(null);
      await pending;
      expect(state.authenticating, isFalse);
      state.dispose();
    },
  );
  Future<GoRouter> render(WidgetTester tester, MarketliftState state) async {
    final router = GoRouter(
      initialLocation: '/sign-in',
      routes: [
        GoRoute(
          path: '/sign-in',
          builder: (_, _) => const Scaffold(body: GoogleSignInButton()),
        ),
        GoRoute(
          path: '/account',
          builder: (_, _) => const Scaffold(body: Text('Account page')),
        ),
        GoRoute(
          path: '/verify/:id',
          builder: (_, s) =>
              Scaffold(body: Text('Verify ${s.pathParameters['id']}')),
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
    return router;
  }

  testWidgets('declining terms never opens account chooser', (tester) async {
    final provider = GoogleTestIdentity();
    final state = MarketliftState(
      api: GoogleTestApi(),
      googleIdentityProvider: provider,
    );
    final router = await render(tester, state);
    await tester.tap(find.text('Continuar com Google'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cancelar'));
    await tester.pumpAndSettle();
    expect(provider.calls, 0);
    expect(state.signedIn, isFalse);
    await tester.pumpWidget(const SizedBox());
    router.dispose();
    state.dispose();
  });
  testWidgets('accepted Google flow opens native account page', (tester) async {
    final state = MarketliftState(
      api: GoogleTestApi(),
      googleIdentityProvider: GoogleTestIdentity(),
    );
    final router = await render(tester, state);
    await tester.tap(find.text('Continuar com Google'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Continuar'));
    await tester.pumpAndSettle();
    expect(find.text('Account page'), findsOneWidget);
    expect(state.account?.id, 'buyer');
    await tester.pumpWidget(const SizedBox());
    router.dispose();
    state.dispose();
  });
  testWidgets(
    'non-authoritative email opens verification instead of account page',
    (tester) async {
      final api = GoogleTestApi()
        ..response = {
          'authenticated': false,
          'requiresVerification': true,
          'id': 'pending',
        };
      final state = MarketliftState(
        api: api,
        googleIdentityProvider: GoogleTestIdentity(),
      );
      final router = await render(tester, state);
      await tester.tap(find.text('Continuar com Google'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Continuar'));
      await tester.pumpAndSettle();
      expect(find.text('Verify pending'), findsOneWidget);
      expect(state.signedIn, isFalse);
      await tester.pumpWidget(const SizedBox());
      router.dispose();
      state.dispose();
    },
  );
}
