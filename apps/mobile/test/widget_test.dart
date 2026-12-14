import 'package:flutter_test/flutter_test.dart';
import 'package:musicalizar_abda/main.dart';

void main() {
  testWidgets('mostra marca Musicalizar - Abda no login', (tester) async {
    await tester.pumpWidget(const MusicalizarAbdaApp());
    expect(find.text('Musicalizar - Abda'), findsOneWidget);
    expect(find.text('Entrar'), findsOneWidget);
  });
}
