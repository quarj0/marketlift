import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:marketlift_mobile/core/marketlift_state.dart';
import 'package:marketlift_mobile/design/marketlift_ui.dart';
import 'package:marketlift_mobile/screens/auth_account.dart';
import 'package:provider/provider.dart';

Widget _host(Widget child) => ChangeNotifierProvider.value(
  value: MarketliftState(),
  child: MaterialApp(theme: marketliftTheme(Brightness.light), home: child),
);

void main() {
  test('extractResetToken accepts a bare token or the emailed link', () {
    expect(extractResetToken('  abc123  '), 'abc123');
    expect(
      extractResetToken('https://marketlift.com.br/reset-password?token=abc123'),
      'abc123',
    );
    expect(extractResetToken(''), '');
  });

  testWidgets('reset starts at the request step and fits a small phone', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(300, 557);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(_host(const PasswordResetScreen()));
    expect(find.text('Recuperar senha'), findsOneWidget);
    expect(find.text('Enviar instruções'), findsOneWidget);

    await tester.tap(find.text('Já tenho o link'));
    await tester.pumpAndSettle();
    expect(find.text('Crie uma nova senha'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a token from a deep link opens the new password step', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(300, 557);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(_host(const PasswordResetScreen(token: 'abc123')));
    expect(find.text('Crie uma nova senha'), findsOneWidget);
    expect(find.text('abc123'), findsOneWidget);
  });

  testWidgets('weak and mismatched passwords are rejected before any request', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(300, 800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(_host(const PasswordResetScreen(token: 'abc123')));
    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(1), 'short');
    await tester.enterText(fields.at(2), 'different');
    await tester.tap(find.text('Atualizar senha'));
    await tester.pump();

    expect(find.text('Use pelo menos 8 caracteres.'), findsOneWidget);
    expect(find.text('As senhas não coincidem.'), findsOneWidget);
    expect(find.text('Senha atualizada'), findsNothing);
  });
}
