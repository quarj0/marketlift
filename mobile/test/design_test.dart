import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:marketlift_mobile/design/marketlift_ui.dart';

void main() {
  testWidgets('brand is available to screen readers', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: marketliftTheme(Brightness.light),
        home: const Scaffold(body: Brand()),
      ),
    );
    expect(find.bySemanticsLabel('Marketlift'), findsOneWidget);
  });
  testWidgets('empty state is accessible and readable', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: emptyState(context, Icons.favorite, 'Empty', 'Add items'),
          ),
        ),
      ),
    );
    expect(find.text('Empty'), findsOneWidget);
    expect(find.text('Add items'), findsOneWidget);
  });
}
