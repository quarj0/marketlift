import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:marketlift_mobile/core/marketlift_state.dart';
import 'package:marketlift_mobile/design/marketlift_ui.dart';
import 'package:marketlift_mobile/screens/onboarding.dart';
import 'package:provider/provider.dart';

Widget _host(MarketliftState state, Widget child) =>
    ChangeNotifierProvider.value(
      value: state,
      child: MaterialApp(theme: marketliftTheme(Brightness.light), home: child),
    );

void main() {
  testWidgets('onboarding fits a small phone and reaches the account actions', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(300, 557);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final state = MarketliftState();

    await tester.pumpWidget(_host(state, const OnboardingScreen()));
    expect(find.text('Encontre o que você procura'), findsOneWidget);
    expect(find.text('Pular'), findsOneWidget);

    for (var i = 0; i < 3; i++) {
      await tester.tap(find.text('Continuar'));
      await tester.pumpAndSettle();
    }

    expect(find.text('Compre com segurança'), findsOneWidget);
    expect(find.text('Criar conta'), findsOneWidget);
    expect(find.text('Entrar'), findsOneWidget);
    expect(find.text('Explorar como visitante'), findsOneWidget);
    expect(find.text('Pular'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('language toggle switches onboarding copy to English', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(300, 557);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final state = MarketliftState();

    await tester.pumpWidget(_host(state, const OnboardingScreen()));
    await tester.tap(find.text('EN'));
    await tester.pumpAndSettle();

    expect(find.text('Find what you are looking for'), findsOneWidget);
    expect(find.text('Continue'), findsOneWidget);
  });

  testWidgets('splash renders the brand and a loading indicator', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(300, 557);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final state = MarketliftState();

    await tester.pumpWidget(_host(state, const SplashScreen()));
    await tester.pump(const Duration(milliseconds: 500));

    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    expect(find.bySemanticsLabel('Marketlift'), findsOneWidget);
    expect(tester.takeException(), isNull);
    // Let the minimum-duration timer finish; state is not ready so it stays.
    await tester.pump(const Duration(seconds: 2));
  });
}
