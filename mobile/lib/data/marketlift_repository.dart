import 'package:image_picker/image_picker.dart';
import '../core/marketlift_api.dart';
import '../models/market_models.dart';

const sellerFields =
    'id name verified sellerType memberSince rating reviews '
    'responseRate activeListings location { state stateCode city district }';
const listingFields =
    'id slug title description price category categoryName '
    'condition location { countryCode state stateCode city district } images '
    'seller { $sellerFields } createdAt status views negotiable featured attributes';

const googleRedirectUri = 'marketlift://auth/google';

class GoogleSignInResult {
  const GoogleSignInResult({this.user, this.pendingVerificationId});
  final MarketUser? user;
  final String? pendingVerificationId;
}

class MarketliftRepository {
  MarketliftRepository(this.api);
  final MarketliftApi api;

  Future<MarketUser?> session() async {
    final data = await api.get('/api/v1/auth/session/');
    if (data['authenticated'] != true || data['user'] == null) return null;
    return MarketUser.fromJson(objectOf(data['user']));
  }

  Future<MarketUser> signIn(String identifier, String password) async {
    final data = await api.post('/api/v1/auth/login/', {
      'emailOrPhone': identifier.trim(),
      'password': password,
    });
    return MarketUser.fromJson(objectOf(data['user']));
  }

  Future<String> register(
    String name,
    String email,
    String phone,
    String password,
  ) async {
    final data = await api.post('/api/v1/auth/register/', {
      'fullName': name.trim(),
      'email': email.trim(),
      'phone': phone.trim(),
      'password': password,
      'terms': true,
      'countryCode': 'BR',
    });
    return textOf(data['id']);
  }

  Future<MarketUser> verifyEmail(String id, String code) async {
    final data = await api.post('/api/v1/auth/verify-email/', {
      'userId': id,
      'code': code,
    });
    return MarketUser.fromJson(objectOf(data['user']));
  }

  Future<void> requestReset(String identifier) async {
    await api.post('/api/v1/auth/password-reset/request/', {
      'identifier': identifier.trim(),
    });
  }

  Future<void> confirmReset(String token, String password) async {
    await api.post('/api/v1/auth/password-reset/confirm/', {
      'token': token.trim(),
      'password': password,
    });
  }

  Future<bool> googleEnabled() async {
    try {
      final data = await api.get('/api/v1/auth/google/');
      return data['enabled'] == true;
    } catch (_) {
      return false;
    }
  }

  /// Returns the Google authorization URL. The backend must redirect the
  /// browser to [googleRedirectUri] with a one-time `code` (or `google_error`).
  Future<Uri> startGoogle(String codeChallenge) async {
    final data = await api.post('/api/v1/auth/google/start/', {
      'countryCode': 'BR',
      'returnTo': '/account',
      'terms': true,
      'client': 'mobile',
      'redirectUri': googleRedirectUri,
      'codeChallenge': codeChallenge,
      'codeChallengeMethod': 'S256',
    });
    final url = Uri.tryParse(textOf(data['authorizationUrl']));
    if (url == null ||
        url.scheme != 'https' ||
        url.host != 'accounts.google.com' ||
        url.path != '/o/oauth2/v2/auth' ||
        url.userInfo.isNotEmpty ||
        (url.hasPort && url.port != 443)) {
      throw MarketliftFailure('Google sign-in is temporarily unavailable.');
    }
    return url;
  }

  Future<GoogleSignInResult> exchangeGoogle(
    String code,
    String codeVerifier,
  ) async {
    final data = await api.post('/api/v1/auth/google/mobile/exchange/', {
      'code': code,
      'codeVerifier': codeVerifier,
    });
    if (data['user'] != null) {
      return GoogleSignInResult(
        user: MarketUser.fromJson(objectOf(data['user'])),
      );
    }
    return GoogleSignInResult(pendingVerificationId: textOf(data['id']));
  }

  Future<void> signOut() async {
    try {
      await api.post('/api/v1/auth/logout/', {});
    } finally {
      await api.clearSession();
    }
  }

  Future<SearchPage> search({
    String q = '',
    String category = '',
    String state = '',
    String city = '',
    double? latitude,
    double? longitude,
    double radiusKm = 25,
    String sort = 'newest',
    double? maxPrice,
    String? cursor,
  }) async {
    final data = await api.get(
      '/api/v1/search/listings/',
      query: {
        'countryCode': 'BR',
        'pageSize': 24,
        'sort': sort,
        if (q.trim().isNotEmpty) 'q': q.trim(),
        if (category.isNotEmpty) 'category': category,
        if (state.isNotEmpty) 'state': state,
        if (city.trim().isNotEmpty) 'city': city.trim(),
        if (latitude != null && longitude != null) ...{
          'latitude': latitude,
          'longitude': longitude,
          'radiusKm': radiusKm,
        },
        'maxPrice': ?maxPrice,
        'cursor': ?cursor,
      },
    );
    return SearchPage(
      items: listOfObjects(
        data['results'] ?? data['items'],
      ).map(MarketListing.fromJson).toList(),
      cursor: data['nextCursor'] == null ? null : textOf(data['nextCursor']),
    );
  }

  Future<MarketListing?> listing(String slug) async {
    final result = await api.graphql(
      'query MobileListing(\$id: String!) { listing(id: \$id) { $listingFields } }',
      {'id': slug},
    );
    if (result['listing'] == null) return null;
    return MarketListing.fromJson(objectOf(result['listing']));
  }

  Future<List<MarketListing>> recent() async {
    final data = await api.graphql(
      'query MobileRecent { recentListings(limit: 16, countryCode: "BR") '
      '{ $listingFields } }',
    );
    return listOfObjects(
      data['recentListings'],
    ).map(MarketListing.fromJson).toList();
  }

  Future<List<MarketListing>> featured() async {
    final data = await api.graphql(
      'query MobileFeatured { featuredListings(limit: 8, countryCode: "BR") '
      '{ $listingFields } }',
    );
    return listOfObjects(
      data['featuredListings'],
    ).map(MarketListing.fromJson).toList();
  }

  Future<void> recordView(String id) async {
    try {
      await api.graphql(
        r'mutation MobileView($id: ID!) { recordListingView(listingId: $id) }',
        {'id': id},
      );
    } catch (_) {
      /* view tracking must never prevent viewing a listing */
    }
  }

  Future<List<MarketListing>> saved() async {
    final data = await api.graphql(
      'query MobileSaved { mySavedListings { $listingFields } }',
    );
    return listOfObjects(
      data['mySavedListings'],
    ).map(MarketListing.fromJson).toList();
  }

  Future<void> setSaved(String id, {required bool save}) async {
    final name = save ? 'saveListing' : 'unsaveListing';
    await api.graphql(
      'mutation MobileSave(\$id: ID!) { $name(listingId: \$id) }',
      {'id': id},
    );
  }

  Future<List<MarketConversation>> conversations() async {
    final data = await api.get('/api/v1/messaging/conversations/');
    return listOfObjects(
      data['results'],
    ).map(MarketConversation.fromJson).toList();
  }

  Future<MarketConversation> startConversation(String listingId) async {
    final data = await api.post('/api/v1/messaging/conversations/', {
      'listingId': listingId,
    });
    return MarketConversation.fromJson(data);
  }

  Future<MarketConversation> conversation(String id) async =>
      MarketConversation.fromJson(
        await api.get('/api/v1/messaging/conversations/$id/'),
      );

  Future<List<MarketMessage>> messages(String id) async {
    final data = await api.get('/api/v1/messaging/conversations/$id/messages/');
    return listOfObjects(data['results']).map(MarketMessage.fromJson).toList();
  }

  Future<MarketMessage> sendMessage(String id, String message) async {
    final data = await api.post(
      '/api/v1/messaging/conversations/$id/messages/',
      {'text': message.trim()},
    );
    return MarketMessage.fromJson(data);
  }

  Future<void> markRead(String id) async {
    await api.post('/api/v1/messaging/conversations/$id/read/', {});
  }

  Future<MarketConversation> offer(
    String listingId,
    double amount, {
    bool portuguese = true,
  }) async {
    final thread = await startConversation(listingId);
    final message = portuguese
        ? 'Gostaria de fazer uma oferta de ${money(amount)}.'
        : 'I would like to make an offer of ${money(amount)}.';
    await sendMessage(thread.id, message);
    return thread;
  }

  Future<List<MarketNotification>> notifications() async {
    final data = await api.graphql(
      'query MobileNotifications { notifications(limit: 100) '
      '{ id type title body createdAt read href data } }',
    );
    return listOfObjects(
      data['notifications'],
    ).map(MarketNotification.fromJson).toList();
  }

  Future<void> readNotification(String id) async {
    await api.graphql(
      r'mutation ReadNotification($id: ID!) { markNotificationRead(notificationId: $id) }',
      {'id': id},
    );
  }

  Future<Map<String, dynamic>> settings() async {
    final data = await api.graphql(
      'query MobileSettings { myAccountSettings { '
      'language emailMessages emailListingUpdates emailRecommendations '
      'pushMessages pushListingUpdates marketingEmails showOnlineStatus } }',
    );
    return objectOf(data['myAccountSettings']);
  }

  Future<Map<String, dynamic>> updateSettings(
    Map<String, dynamic> changes,
  ) async {
    final data = await api.graphql(
      r'mutation MobileSettingsUpdate($input: AccountSettingsInput!) { '
      r'updateMyAccountSettings(input: $input) { '
      'language emailMessages emailListingUpdates emailRecommendations '
      'pushMessages pushListingUpdates marketingEmails showOnlineStatus } }',
      {'input': changes},
    );
    return objectOf(data['updateMyAccountSettings']);
  }

  Future<List<Map<String, dynamic>>> orders({bool seller = false}) async {
    final field = seller ? 'mySellerOrders' : 'myOrders';
    final data = await api.graphql(
      'query MobileOrders { $field(offset: 0, limit: 50) { '
      'id reference status fulfillmentMethod totalCents currency '
      'createdAt listingSnapshot shipment { status trackingCode carrier } '
      '} }',
    );
    return listOfObjects(data[field]);
  }

  Future<void> confirmReceived(String orderId) async {
    await api.graphql(
      r'mutation MobileReceived($id: ID!) { '
      r'confirmCommerceOrderReceived(orderId: $id) { id status } }',
      {'id': orderId},
    );
  }

  Future<MarketUser> activateSelling() async {
    await api.graphql(
      'mutation MobileActivateSelling { '
      'activateSelling { id name verified sellerType activeListings memberSince } }',
    );
    final account = await session();
    if (account == null) throw MarketliftFailure('Sign in before selling.');
    return account;
  }

  Future<List<MarketListing>> myListings() async {
    final data = await api.graphql(
      'query MobileMine { myListings { $listingFields } }',
    );
    return listOfObjects(
      data['myListings'],
    ).map(MarketListing.fromJson).toList();
  }

  Future<void> listingStatus(String id, String action) async {
    const mapping = {
      'publish': 'publishListing',
      'pause': 'pauseListing',
      'sold': 'markListingSold',
    };
    final mutation = mapping[action];
    if (mutation == null) throw ArgumentError.value(action);
    await api.graphql(
      'mutation MobileStatus(\$id: ID!) { '
      '$mutation(listingId: \$id) { id status } }',
      {'id': id},
    );
  }

  Future<List<Map<String, dynamic>>> categories() async {
    final data = await api.graphql(
      'query MobileCategories { categories { id name active '
      'condition { enabled required options } '
      'subcategories { id name active } } }',
    );
    return listOfObjects(data['categories']);
  }


  /// Individual category schemas include subcategory fields, pricing and
  /// dependent option metadata. The root categories query is only a summary.
  Future<Map<String, dynamic>> categoryDetails(String id) async {
    final data = await api.graphql(
      r'query MobileCategory($id: String!) { category(id: $id) { '
      'id name active schemaVersion pricing { mode label placeholder } '
      'condition { enabled required options } '
      'fields { id label type required allowCustomValue dependsOn '
      'lazyOptions placeholder helpText uiGroup unit min max step '
      'options { value label } } '
      '} }',
      {'id': id},
    );
    final value = objectOf(data['category']);
    if (value.isEmpty) {
      throw MarketliftFailure('This category is no longer available.');
    }
    return value;
  }

  Future<List<Map<String, dynamic>>> categoryFieldOptions({
    required String category,
    required String field,
    String? parentValue,
    String search = '',
  }) async {
    final data = await api.graphql(
      r'query MobileCategoryOptions($category: String!, $field: String!, '
      r'$parent: String, $search: String) { '
      r'categoryFieldOptions(categoryId: $category, fieldId: $field, '
      r'parentValue: $parent, search: $search, limit: 100) { value label } }',
      {
        'category': category,
        'field': field,
        'parent': parentValue,
        'search': search,
      },
    );
    return listOfObjects(data['categoryFieldOptions']);
  }

  Future<List<Map<String, dynamic>>> brazilStates() async {
    final data = await api.get(
      '/api/v1/locations/states/',
      query: {'countryCode': 'BR'},
    );
    return listOfObjects(data['states']);
  }

  Future<List<String>> brazilCities(String state, {String query = ''}) async {
    if (state.isEmpty) return const [];
    final data = await api.get('/api/v1/locations/cities/', query: {
      'countryCode': 'BR',
      'state': state,
      'q': query.trim(),
      'limit': 100,
    });
    return (data['cities'] as List<dynamic>? ?? const [])
        .map((city) => city is String
            ? city
            : textOf(objectOf(city)['name']))
        .where((name) => name.isNotEmpty)
        .toList();
  }

  Future<Map<String, dynamic>?> sellerVerification() async {
    final data = await api.graphql(
      'query MobileVerification { mySellerVerification { '
      'id status cpfMasked legalName submittedAt decisionNote } }',
    );
    if (data['mySellerVerification'] == null) return null;
    return objectOf(data['mySellerVerification']);
  }

  Future<Map<String, dynamic>> submitSellerVerification({
    required String name,
    required String cpf,
    required String birthDate,
  }) async {
    final data = await api.graphql(
      r'mutation MobileVerifySeller($input: VerificationSubmissionInput!) { '
      r'submitSellerVerification(input: $input) { '
      'id status cpfMasked submittedAt } }',
      {
        'input': {
          'legalName': name.trim(),
          'cpf': cpf.replaceAll(RegExp(r'\D'), ''),
          'birthDate': birthDate,
          'countryCode': 'BR',
        },
      },
    );
    return objectOf(data['submitSellerVerification']);
  }

  Future<Map<String, dynamic>> listingCommerce(String listingId) async {
    final data = await api.graphql(
      r'query MobileListingCommerce($id: String!) { '
      r'listingCommerce(listingId: $id) { '
      'checkoutEnabled fulfillmentMethods stockQuantity reasons } }',
      {'id': listingId},
    );
    return objectOf(data['listingCommerce']);
  }

  Future<Map<String, dynamic>> checkoutQuote(
    String listingId, String fulfillmentMethod,
  ) async {
    final data = await api.graphql(
      r'query MobileCheckoutQuote($id: String!, $method: String!) { '
      r'commerceCheckoutQuote(listingId: $id, fulfillmentMethod: $method) { '
      'quantity totalCents subtotalCents shippingAmountCents currency } }',
      {'id': listingId, 'method': fulfillmentMethod},
    );
    return objectOf(data['commerceCheckoutQuote']);
  }

  /// Creates an order but never collects raw card information in the app.
  /// A provider-hosted checkout URL handles card/Pix payment externally.
  Future<Map<String, dynamic>> createCheckout({
    required String listingId,
    required String fulfillment,
    required String paymentMethod,
    required String idempotencyKey,
    Map<String, dynamic> shippingAddress = const {},
  }) async {
    final data = await api.graphql(
      r'mutation MobileCheckout($id: ID!, $fulfillment: String!, '
      r'$payment: String!, $key: String!, $address: JSON!) { '
      r'createCommerceCheckout(listingId: $id, fulfillmentMethod: $fulfillment, '
      r'paymentMethod: $payment, customerDocument: "", customerPhone: "", '
      r'idempotencyKey: $key, shippingAddress: $address) { '
      'order { id reference status } '
      'payment { id status checkoutData } } }',
      {
        'id': listingId,
        'fulfillment': fulfillment,
        'payment': paymentMethod,
        'key': idempotencyKey,
        'address': shippingAddress,
      },
    );
    return objectOf(data['createCommerceCheckout']);
  }

  Future<String> upload(XFile file, String purpose) async {
    final bytes = await file.readAsBytes();
    final name = file.name.toLowerCase();
    final mime = name.endsWith('.png')
        ? 'image/png'
        : name.endsWith('.webp')
        ? 'image/webp'
        : name.endsWith('.mp4')
        ? 'video/mp4'
        : 'image/jpeg';
    final prepared = await api.post('/api/v1/uploads/prepare/', {
      'purpose': purpose,
      'name': file.name,
      'mimeType': mime,
      'size': bytes.length,
    });
    final upload = objectOf(prepared['upload']);
    final target = objectOf(prepared['target']);
    final id = textOf(upload['id']);
    if (id.isEmpty) throw MarketliftFailure('Upload could not be prepared.');
    try {
      await api.uploadBytes(
        textOf(target['url']),
        bytes,
        method: textOf(target['method'], 'PUT'),
        headers: objectOf(
          target['headers'],
        ).map((k, v) => MapEntry(k, textOf(v))),
        fields: objectOf(
          target['fields'],
        ).map((k, v) => MapEntry(k, textOf(v))),
        contentType: mime,
      );
      await api.post('/api/v1/uploads/$id/complete/', {});
      return id;
    } catch (_) {
      try {
        await api.request('DELETE', '/api/v1/uploads/$id/');
      } catch (_) {
        /* best effort */
      }
      rethrow;
    }
  }

  Future<MarketListing> publish({
    required String title,
    required String description,
    required double price,
    required String category,
    required String city,
    required String state,
    required List<XFile> photos,
    bool negotiable = false,
    String condition = '',
    Map<String, dynamic> attributes = const {},
    String district = '',
    bool priceOptional = false,
  }) async {
    final limit = category == 'vehicles'
        ? 10
        : category == 'properties'
        ? 7
        : 6;
    if (!priceOptional && price <= 0) {
      throw MarketliftFailure('This category requires a valid price.');
    }
    if (photos.length < 3 || photos.length > limit) {
      throw MarketliftFailure('Choose 3 to $limit photos.');
    }
    final ids = <String>[];
    try {
      for (final file in photos) {
        ids.add(await upload(file, 'listing_image'));
      }
      final data = await api.graphql(
        'mutation MobilePublish(\$input: ListingInput!) { '
        'createAndPublishListing(input: \$input) { $listingFields } }',
        {
          'input': {
            'categoryId': category,
            'title': title.trim(),
            'description': description.trim(),
            'countryCode': 'BR',
            'state': state.trim(),
            'stateCode': state.trim(),
            'city': city.trim(),
            'price': priceOptional && price <= 0 ? null : price,
            'negotiable': negotiable,
            'condition': condition,
            'district': district.trim(),
            'imageUploadIds': ids,
            'attributes': attributes,
          },
        },
      );
      return MarketListing.fromJson(objectOf(data['createAndPublishListing']));
    } catch (_) {
      for (final id in ids) {
        try {
          await api.request('DELETE', '/api/v1/uploads/$id/');
        } catch (_) {
          /* best effort */
        }
      }
      rethrow;
    }
  }
}
