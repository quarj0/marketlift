import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:marketlift_delivery/api.dart';
import 'package:marketlift_delivery/controller.dart';
import 'package:marketlift_delivery/main.dart';

class FakeApi implements CourierApi {
  String onboardingStatus = 'inactive';
  bool active = true, available = true, disconnected = false, signedOut = false;
  int calls = 0, forgotten = 0;
  String state = 'assigned';
  bool uncertain = false, deny = false;
  final keys = <String>[];
  final bodies = <Json>[];
  Json get row => {
    'id': 'a-dispatch',
    'order_id': 'private-order-id',
    'reference': 'ML-0123',
    'title': 'Parcel',
    'quantity': 1,
    'state': state,
    'updated_at': '2026-12-24T12:00:00Z',
    'shipping_address': {
      'street': 'Rua Example',
      'number': '12',
      'city': 'São Paulo',
      'private': 'secret',
    },
    'allowed_actions': switch (state) {
      'assigned' => ['accept', 'decline'],
      'accepted' => ['start'],
      'out_for_delivery' => ['complete', 'exception', 'location'],
      'exception' => ['return'],
      _ => [],
    },
  };
  void _check() {
    if (deny) throw const DeliveryError(403, 'inactive');
    if (disconnected) throw const DeliveryError(0, 'network');
  }

  @override
  Future<Json> me() async {
    _check();
    return {
      'active': active,
      'available': available,
      'onboarding_status': onboardingStatus,
    };
  }

  @override
  Future<Json> signIn(String identifier, String password) => me();
  @override
  Future<Json> onboarding() async => {
    'active': false,
    'available': false,
    'onboarding_status': 'pending',
  };
  @override
  Future<Json> assignment(String id) async {
    _check();
    return row;
  }

  @override
  Future<Json> assignments({required bool history, required int offset}) async {
    _check();
    final completed = {
      'returned',
      'declined',
      'delivered',
      'cancelled',
    }.contains(state);
    return {
      'results': history == completed && offset == 0 ? [row] : [],
      'count': history == completed ? 1 : 0,
    };
  }

  @override
  Future<Json> availability(bool value) async {
    _check();
    available = value;
    return me();
  }

  @override
  Future<Json> action(String id, String action, Json body, String key) async {
    _check();
    calls++;
    keys.add(key);
    bodies.add(body);
    if (uncertain) {
      uncertain = false;
      throw const DeliveryError(0, 'network');
    }
    state = switch (action) {
      'accept' => 'accepted',
      'decline' => 'declined',
      'start' => 'out_for_delivery',
      'complete' when body['pin'] == '123456' => 'delivered',
      'complete' => throw const DeliveryError(409, 'pin_invalid'),
      'exception' => 'exception',
      'return' => 'returned',
      _ => state,
    };
    return row;
  }

  @override
  Future<void> signOut() async {
    signedOut = true;
    await forget();
  }

  @override
  Future<void> forget() async {
    forgotten++;
  }
}

void main() {
  test('inactive role receives no assignment and can sign out', () async {
    final api = FakeApi()..active = false;
    final c = CourierController(api);
    await c.initialize();
    expect(c.signedIn, false);
    expect(c.items, isEmpty);
    expect(c.accountStatus, 'inactive');
    await c.logout();
    expect(api.signedOut, true);
    c.dispose();
  });

  test(
    'ordinary marketplace account requests access but stays pending',
    () async {
      final api = FakeApi()
        ..active = false
        ..onboardingStatus = 'not_started';
      final c = CourierController(api);
      await c.initialize();
      expect(c.accountStatus, 'not_started');
      await c.requestOnboarding();
      expect(c.accountStatus, 'pending');
      expect(c.items, isEmpty);
      expect(c.signedIn, false);
      c.dispose();
    },
  );

  test(
    'full delivery accepts, confirms pickup and verifies PIN server response',
    () async {
      final api = FakeApi();
      final c = CourierController(api);
      await c.initialize();
      expect(c.items.single.address, 'Rua Example, 12, São Paulo');
      await c.perform(c.items.single, 'accept');
      expect(c.items.single.state, 'accepted');
      await c.perform(c.items.single, 'start');
      expect(c.items.single.state, 'out_for_delivery');
      await c.perform(c.items.single, 'complete', {'pin': '000000'});
      expect(c.error, 'pin_invalid');
      expect(c.items.single.state, 'out_for_delivery');
      await c.perform(c.items.single, 'complete', {'pin': '123456'});
      expect(c.items, isEmpty);
      await c.refresh(showHistory: true);
      expect(c.items.single.state, 'delivered');
      await c.logout();
      expect(c.items, isEmpty);
      expect(c.signedIn, false);
      c.dispose();
    },
  );

  test(
    'uncertain outcome retries same key and no unrelated action is sent',
    () async {
      final api = FakeApi()..uncertain = true;
      final c = CourierController(api);
      await c.initialize();
      await c.perform(c.items.single, 'accept');
      expect(c.pending, isNotNull);
      expect(c.items.single.state, 'assigned');
      expect(c.online, false);
      await c.perform(c.items.single, 'decline');
      expect(api.calls, 1);
      await c.retry();
      expect(api.keys[0], api.keys[1]);
      expect(c.pending, isNull);
      expect(c.items.single.state, 'accepted');
      c.dispose();
    },
  );

  test('revoked rider wipes private assignments and pending retry', () async {
    final api = FakeApi()..uncertain = true;
    final c = CourierController(api);
    await c.initialize();
    await c.perform(c.items.single, 'accept');
    api.deny = true;
    await c.refresh();
    expect(c.signedIn, false);
    expect(c.items, isEmpty);
    expect(c.pending, isNull);
    expect(api.forgotten, 1);
    c.dispose();
  });

  test(
    'issue then physical return and history; no unadvertised action',
    () async {
      final api = FakeApi();
      final c = CourierController(api);
      await c.initialize();
      await c.perform(c.items.single, 'complete', {'pin': '123456'});
      expect(api.calls, 0);
      await c.perform(c.items.single, 'accept');
      await c.perform(c.items.single, 'start');
      await c.perform(c.items.single, 'exception', {'reason': 'safety'});
      expect(c.items.single.state, 'exception');
      await c.perform(c.items.single, 'return');
      await c.refresh(showHistory: true);
      expect(c.items.single.state, 'returned');
      c.dispose();
    },
  );

  testWidgets(
    '320px Portuguese UI does not show order id or private address keys',
    (tester) async {
      tester.view.physicalSize = const Size(320, 800);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final c = CourierController(FakeApi());
      await tester.pumpWidget(
        CourierApp(controller: c, locale: const Locale('pt', 'BR')),
      );
      await tester.pumpAndSettle();
      expect(find.text('Marketlift Entregas'), findsOneWidget);
      expect(find.text('Aceitar entrega'), findsOneWidget);
      expect(find.text('private-order-id'), findsNothing);
      expect(find.textContaining('secret'), findsNothing);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
      c.dispose();
    },
  );

  testWidgets('large text and dark theme remain usable at narrow width', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 800);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 1.8;
    tester.platformDispatcher.platformBrightnessTestValue = Brightness.dark;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    addTearDown(tester.platformDispatcher.clearPlatformBrightnessTestValue);
    final c = CourierController(FakeApi()..deny = true);
    await tester.pumpWidget(
      CourierApp(controller: c, locale: const Locale('en')),
    );
    await tester.pumpAndSettle();
    expect(find.text('Sign in'), findsOneWidget);
    expect(find.text('Set or reset password ↗'), findsOneWidget);
    expect(find.text('Create Marketlift account ↗'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox());
    c.dispose();
  });
}
