import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:marketlift_mobile/core/marketlift_state.dart';
import 'package:marketlift_mobile/design/marketlift_ui.dart';
import 'package:marketlift_mobile/screens/auth_account.dart';
import 'package:provider/provider.dart';

class _FakeState extends MarketliftState {
  _FakeState({required bool enabled}) {
    googleEnabled = enabled;
  }

  @override
  Future<void> loadGoogleStatus() async {}
}

Widget _host(MarketliftState state, Widget child) =>
    ChangeNotifierProvider<MarketliftState>.value(
      value: state,
      child: MaterialApp(theme: marketliftTheme(Brightness.light), home: child),
    );

void main() {
  testWidgets('Google button is hidden until the backend enables it', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(300, 557);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      _host(_FakeState(enabled: false), const LoginScreen()),
    );
    expect(find.text('Continuar com o Google'), findsNothing);
  });

  testWidgets('Google button shows on sign in and register at 300px', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(300, 557);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      _host(_FakeState(enabled: true), const LoginScreen()),
    );
    await tester.scrollUntilVisible(
      find.text('Continuar com o Google'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Continuar com o Google'), findsOneWidget);
    expect(tester.takeException(), isNull);

    await tester.pumpWidget(
      _host(_FakeState(enabled: true), const RegisterScreen()),
    );
    await tester.scrollUntilVisible(
      find.text('Continuar com o Google'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Continuar com o Google'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  test('a callback with no pending request is ignored', () async {
    final state = _FakeState(enabled: true);
    final result = await state.completeGoogle(
      Uri.parse('marketlift://auth/google?code=abc'),
    );
    expect(result, isNull);
    expect(state.signedIn, isFalse);
  });
}
