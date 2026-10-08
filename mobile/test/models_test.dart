import 'package:flutter_test/flutter_test.dart';
import 'package:marketlift_mobile/models/market_models.dart';

void main() {
  test('BRL format matches marketplace prices', () {
    expect(money(80000), contains('80.000,00'));
  });
  test('parses search listing without embedded seller detail', () {
    final listing = MarketListing.fromJson({
      'id': 'abc',
      'slug': 'hyundai-car',
      'title': 'Hyundai',
      'price': 80000,
      'images': ['https://example.com/car.webp'],
      'location': {'city': 'São Paulo', 'stateCode': 'SP'},
      'seller': {'id': 's1', 'name': 'Verified Seller'},
      'negotiable': true,
    });
    expect(listing.formattedPrice, contains('80.000,00'));
    expect(listing.location, contains('São Paulo'));
    expect(listing.negotiable, isTrue);
    expect(listing.images, hasLength(1));
  });
  test('parses chat history with sender and timestamps', () {
    final message = MarketMessage.fromJson({
      'id': 'm1',
      'senderId': 'u1',
      'text': 'Olá',
      'createdAt': '2026-10-01T17:00:00Z',
    });
    expect(message.senderId, 'u1');
    expect(message.createdAt.year, 2026);
  });
}
