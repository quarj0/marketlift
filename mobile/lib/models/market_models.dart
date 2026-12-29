import 'package:intl/intl.dart';

Map<String, dynamic> objectOf(Object? raw) =>
    raw is Map ? raw.map((key, value) => MapEntry('$key', value)) : {};

List<Map<String, dynamic>> listOfObjects(Object? raw) =>
    raw is List ? raw.map(objectOf).toList(growable: false) : [];

String textOf(Object? raw, [String fallback = '']) =>
    raw == null ? fallback : '$raw';

double numberOf(Object? raw) =>
    raw is num ? raw.toDouble() : double.tryParse('$raw') ?? 0;

bool boolOf(Object? raw) => raw == true;

String currencyFor(String country) =>
    const {
      'BR': 'BRL',
      'GH': 'GHS',
      'NG': 'NGN',
      'KE': 'KES',
      'ZA': 'ZAR',
      'CI': 'XOF',
    }[country] ??
    'BRL';
String money(Object? value, {String currency = 'BRL'}) => NumberFormat.currency(
  locale: currency == 'BRL' ? 'pt_BR' : 'en',
  name: currency,
  symbol: currency == 'BRL' ? 'R\$' : currency,
).format(numberOf(value));

class MarketUser {
  const MarketUser({
    required this.id,
    required this.name,
    required this.email,
    this.phone = '',
    this.sellerId,
    this.verified = false,
  });
  final String id;
  final String name;
  final String email;
  final String phone;
  final String? sellerId;
  final bool verified;

  factory MarketUser.fromJson(Map<String, dynamic> raw) {
    final seller = objectOf(raw['sellerProfile']);
    return MarketUser(
      id: textOf(raw['id']),
      name: textOf(raw['name'], 'Account'),
      email: textOf(raw['email']),
      phone: textOf(raw['phone']),
      sellerId: seller.isEmpty ? null : textOf(seller['sellerId']),
      verified: boolOf(seller['verified']),
    );
  }
}

class MarketListing {
  const MarketListing({
    required this.id,
    required this.slug,
    required this.title,
    required this.price,
    required this.images,
    required this.location,
    required this.category,
    required this.sellerId,
    this.description = '',
    this.countryCode = 'BR',
    this.sellerName = 'Seller',
    this.condition = '',
    this.createdAt = '',
    this.status = 'published',
    this.views = 0,
    this.negotiable = false,
    this.featured = false,
    this.videoUrl = '',
    this.attributes = const {},
    this.translationRevision = '',
    this.translationPublic = false,
  });
  final String id;
  final String slug;
  final String title;
  final double price;
  final List<String> images;
  final String location;
  final String category;
  final String sellerId;
  final String sellerName;
  final String description;
  final String countryCode;
  final String condition;
  final String createdAt;
  final String status;
  final int views;
  final bool negotiable;
  final bool featured;
  final String videoUrl;
  final Map<String, dynamic> attributes;
  final String translationRevision;
  final bool translationPublic;
  String get image => images.isEmpty ? '' : images.first;
  String get formattedPrice => money(price, currency: currencyFor(countryCode));

  factory MarketListing.fromJson(
    Map<String, dynamic> raw, {
    bool publicSearch = false,
  }) {
    final area = objectOf(raw['location']);
    final seller = objectOf(raw['seller']);
    final pictures = raw['images'] is List
        ? (raw['images'] as List)
              .where((item) => item != null && '$item'.isNotEmpty)
              .map((item) => '$item')
              .toList()
        : <String>[];
    final parts = [
      textOf(area['city']),
      textOf(area['stateCode']),
      textOf(area['district']),
    ].where((part) => part.isNotEmpty);
    return MarketListing(
      id: textOf(raw['id']),
      slug: textOf(raw['slug']),
      title: textOf(raw['title']),
      description: textOf(raw['description']),
      countryCode: textOf(area['countryCode'], 'BR'),
      price: numberOf(raw['price']),
      images: pictures,
      location: parts.join(' · '),
      category: textOf(raw['categoryName'], textOf(raw['category'])),
      sellerId: textOf(seller['id'], textOf(raw['sellerId'])),
      sellerName: textOf(seller['name'], 'Seller'),
      condition: textOf(raw['condition']),
      createdAt: textOf(raw['createdAt']),
      status: textOf(raw['status'], 'published'),
      views: (raw['views'] is num) ? (raw['views'] as num).toInt() : 0,
      negotiable: boolOf(raw['negotiable']),
      featured: boolOf(raw['featured']),
      videoUrl: textOf(raw['videoUrl']),
      attributes: objectOf(raw['attributes']),
      translationRevision: textOf(raw['translationRevision']),
      translationPublic: raw['status'] == 'published' || publicSearch,
    );
  }
}

class MarketConversation {
  const MarketConversation({
    required this.id,
    required this.participant,
    required this.listingTitle,
    required this.listingImage,
    this.lastMessage = '',
    this.unread = 0,
    this.listingPrice = 0,
    this.blocked = false,
    this.archived = false,
    this.participantId = '',
  });
  final String id;
  final String participant;
  final String listingTitle;
  final String listingImage;
  final String lastMessage;
  final int unread;
  final double listingPrice;
  final bool blocked;
  final bool archived;
  final String participantId;

  factory MarketConversation.fromJson(Map<String, dynamic> raw) {
    final p = objectOf(raw['participant']);
    final l = objectOf(raw['listing']);
    return MarketConversation(
      id: textOf(raw['id']),
      blocked: boolOf(raw['blocked']),
      archived: boolOf(raw['archived']),
      participantId: textOf(p['id']),
      participant: textOf(p['name'], 'Seller'),
      listingTitle: textOf(l['title']),
      listingImage: textOf(l['primaryImage']),
      listingPrice: numberOf(l['price']),
      lastMessage: textOf(raw['lastMessage']),
      unread: (raw['unread'] is num) ? (raw['unread'] as num).toInt() : 0,
    );
  }
}

class MarketMessage {
  const MarketMessage({
    required this.id,
    required this.senderId,
    required this.text,
    required this.createdAt,
    this.createdAtRaw = '',
    this.attachmentUrl,
  });
  final String id;
  final String senderId;
  final String text;
  final DateTime createdAt;
  final String createdAtRaw;
  final String? attachmentUrl;

  factory MarketMessage.fromJson(Map<String, dynamic> raw) {
    final attachment = objectOf(raw['attachment']);
    return MarketMessage(
      id: textOf(raw['id']),
      senderId: textOf(raw['senderId']),
      text: textOf(raw['text']),
      createdAt:
          DateTime.tryParse(textOf(raw['createdAt']))?.toLocal() ??
          DateTime.now(),
      createdAtRaw: textOf(raw['createdAt']),
      attachmentUrl: attachment['url'] == null
          ? null
          : textOf(attachment['url']),
    );
  }
}

class MarketNotification {
  const MarketNotification({
    required this.id,
    required this.title,
    required this.body,
    required this.href,
    required this.read,
  });
  final String id;
  final String title;
  final String body;
  final String href;
  final bool read;
  factory MarketNotification.fromJson(Map<String, dynamic> raw) =>
      MarketNotification(
        id: textOf(raw['id']),
        title: textOf(raw['title']),
        body: textOf(raw['body']),
        href: textOf(raw['href']),
        read: boolOf(raw['read']),
      );
}

class SearchPage {
  const SearchPage({required this.items, this.cursor});
  final List<MarketListing> items;
  final String? cursor;
}
