import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/main.dart';

void main() {
  testWidgets('SlacApp renders successfully smoke test', (WidgetTester tester) async {
    await tester.pumpWidget(const ProviderScope(child: SlacApp()));
    expect(find.text('SLAC Real-time Calling'), findsOneWidget);
  });
}
