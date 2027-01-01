import 'package:flutter_test/flutter_test.dart';
import 'package:marketlift_mobile/screens/seller_verification.dart';

void main() {
  group('Brazilian CPF validation', () {
    test('accepts an eleven-digit CPF with valid check digits', () {
      expect(validBrazilCpf('529.982.247-25'), isTrue);
      expect(validBrazilCpf('52998224725'), isTrue);
    });

    test('rejects malformed or repeated-digit CPFs', () {
      expect(validBrazilCpf('111.111.111-11'), isFalse);
      expect(validBrazilCpf('12345678900'), isFalse);
      expect(validBrazilCpf('1234'), isFalse);
      expect(validBrazilCpf(''), isFalse);
      expect(validBrazilCpf('529.982.247-26'), isFalse);
    });
  });
}
