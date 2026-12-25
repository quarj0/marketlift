import '../models/market_models.dart';

/// Mirrors the platform's category ancestry rules. The API remains authoritative.
class ListingPhotoLimits {
  const ListingPhotoLimits(this.minimum, this.maximum);
  final int minimum;
  final int maximum;

  bool accepts(int count) => count >= minimum && count <= maximum;
}

List<Map<String, dynamic>>? categoryPath(
  List<Map<String, dynamic>> categories,
  String id,
) {
  for (final category in categories) {
    if (category['id'] == id) return [category];
    final nested = categoryPath(listOfObjects(category['subcategories']), id);
    if (nested != null) return [category, ...nested];
  }
  return null;
}

ListingPhotoLimits listingPhotoLimits(
  List<Map<String, dynamic>> categories,
  String categoryId,
  Map<String, dynamic> policy,
) {
  final path = categoryPath(categories, categoryId) ?? const [];
  final root = path.isEmpty ? categoryId : textOf(path.first['id']);
  final defaultMin = policy['minListingImages'];
  final defaultMax = policy['maxListingImages'];
  int? inherited;
  for (final node in path.reversed) {
    final value = node['minimumImages'];
    if (value is int && value >= 0) {
      inherited = value;
      break;
    }
  }
  final minimum =
      inherited ??
      (root == 'jobs' || root == 'services'
          ? 0
          : defaultMin is int && defaultMin >= 0
          ? defaultMin
          : 3);
  final maximum = root == 'vehicles'
      ? 10
      : root == 'properties' || root == 'property'
      ? 7
      : defaultMax is int && defaultMax >= 0
      ? defaultMax
      : 6;
  return ListingPhotoLimits(minimum, maximum);
}
