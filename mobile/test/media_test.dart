import 'package:flutter_test/flutter_test.dart';
import 'package:marketlift_mobile/core/category_photos.dart';
import 'package:marketlift_mobile/core/marketlift_media.dart';

void main() {
  test('relative upload paths resolve against the API host', () {
    expect(
      resolveMarketliftMediaUrl(
        '/api/v1/uploads/abc/variants/detail/',
      ),
      'https://api.marketlift.com.br/api/v1/uploads/abc/variants/detail/',
    );
    expect(
      resolveMarketliftMediaUrl('api/v1/uploads/abc/variants/detail/'),
      'https://api.marketlift.com.br/api/v1/uploads/abc/variants/detail/',
    );
  });

  test('absolute media URLs and empty values are left unchanged', () {
    expect(
      resolveMarketliftMediaUrl('https://cdn.example.com/a.webp'),
      'https://cdn.example.com/a.webp',
    );
    expect(resolveMarketliftMediaUrl(''), '');
  });

  test('web artwork paths resolve against the public web origin', () {
    expect(
      resolveMarketliftWebAsset('/images/categories/properties.webp'),
      'https://marketlift.com.br/images/categories/properties.webp',
    );
  });

  test('category artwork mirrors the website catalog', () {
    final local = categoryPhotoFor('properties');
    expect(local, isNotNull);
    expect(local!.cover, isTrue);
    expect(
      local.url,
      'https://marketlift.com.br/images/categories/properties.webp',
    );

    final remote = categoryPhotoFor('vehicles');
    expect(remote, isNotNull);
    expect(remote!.cover, isFalse);
    expect(
      remote.url,
      'https://assets.marketlift.com.br/categories/photographic/v1/vehicles.webp',
    );

    expect(categoryPhotoFor('not-a-real-category'), isNull);
  });

  test('every active storefront category has artwork', () {
    const activeIds = [
      'properties',
      'land',
      'home',
      'agriculture',
      'electronics',
      'business',
      'vehicles',
      'property',
      'home-furniture-appliances',
      'fashion',
      'beauty-personal-care',
      'babies-kids',
      'animals-pets',
      'food-agriculture-farming',
      'jobs',
      'services',
      'repair-construction',
      'business-industry',
      'leisure-activities',
      'other',
    ];
    for (final id in activeIds) {
      expect(categoryPhotoFor(id), isNotNull, reason: 'missing artwork: $id');
    }
  });
}
