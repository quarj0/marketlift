import 'package:image_picker/image_picker.dart';

import '../core/marketlift_api.dart';
import '../core/listing_media.dart';
import '../core/listing_translation.dart';
import '../core/native_upload.dart';
import '../models/market_models.dart';

const sellerListingPageSize = 24;

const sellerFields =
    'id name verified sellerType memberSince rating reviews '
    'responseRate activeListings location { state stateCode city district }';
const listingFields =
    'id slug title description price category categoryName '
    'condition location { countryCode state stateCode city district } images videoUrl '
    'seller { $sellerFields } createdAt status views negotiable featured attributes translationRevision';

class MarketliftRepository {
  MarketliftRepository(this.api);
  final MarketliftApi api;
  late final ListingTranslationClient translations = ListingTranslationClient(
    api,
  );
  String countryCode = 'BR';
  Map<String, dynamic> market = {'countryCode': 'BR', 'currency': 'BRL'};

  List<Map<String, dynamic>> _categoryTree = [];
  Map<String, dynamic> _listingMedia = {};

  Future<Map<String, dynamic>> capabilities() async {
    final response = await api.get('/api/v1/market/');
    _listingMedia = objectOf(response['listingMedia']);
    return response;
  }

  ListingPhotoLimits photoLimits(String category) =>
      listingPhotoLimits(_categoryTree, category, _listingMedia);

  Future<List<Map<String, dynamic>>> searchLocations(
    String query, {
    String? countryCode,
  }) async {
    final data = await api.get(
      '/api/v1/locations/search/',
      query: {
        'q': query.trim(),
        'countryCode': countryCode ?? this.countryCode,
        'limit': 8,
      },
    );
    return listOfObjects(data['results']);
  }

  static const reviewFields =
      'id sellerId sellerName reviewerId reviewerName listingTitle rating comment date sellerReply';

  Future<Map<String, dynamic>> publicSeller(String id) async {
    final data = await api.graphql(
      'query MobilePublicSeller(\$id: ID!, \$limit: Int!) { '
      'seller(id: \$id) { $sellerFields bio isFollowed followerCount } '
      'listings(filters: {sellerId: \$id, sort: "newest"}, limit: \$limit, offset: 0) { $listingFields } '
      'sellerReviews(sellerId: \$id, limit: 100) { $reviewFields } }',
      {'id': id, 'limit': sellerListingPageSize + 1},
    );
    return data;
  }

  // Use the same seller-scoped public listing query and stable newest order
  // as the first page. One extra row indicates whether a new page exists.
  Future<List<Map<String, dynamic>>> publicSellerListings(
    String id, {
    required int offset,
  }) async {
    if (offset < 0 || offset > 2147483600) {
      throw ArgumentError.value(offset, 'offset');
    }
    final data = await api.graphql(
      'query MobilePublicSellerListings(\$id: ID!, \$offset: Int!, \$limit: Int!) { '
      'listings(filters: {sellerId: \$id, sort: "newest"}, limit: \$limit, offset: \$offset) { $listingFields } }',
      {'id': id, 'offset': offset, 'limit': sellerListingPageSize + 1},
    );
    return listOfObjects(data['listings']);
  }

  Future<void> followSeller(String id, bool follow) async {
    final op = follow ? 'followSeller' : 'unfollowSeller';
    await api.graphql(
      'mutation(\$id: ID!) { $op(sellerId: \$id) { isFollowed } }',
      {'id': id},
    );
  }

  Future<List<Map<String, dynamic>>> reviews({bool seller = false}) async {
    final field = seller ? 'mySellerReviews' : 'myReviews';
    final data = await api.graphql('query { $field { $reviewFields } }');
    return listOfObjects(data[field]);
  }

  Future<void> addReview(String sellerId, int rating, String comment) async {
    await api.graphql(
      r'mutation($input: CreateReviewInput!) { createReview(input: $input) { id } }',
      {
        'input': {'sellerId': sellerId, 'rating': rating, 'comment': comment},
      },
    );
  }

  Future<void> replyReview(String id, String reply) async {
    await api.graphql(
      r'mutation($id: ID!, $reply: String!) { replyToReview(reviewId: $id, reply: $reply) { id } }',
      {'id': id, 'reply': reply},
    );
  }

  Future<void> deleteReview(String id) async {
    await api.graphql(r'mutation($id: ID!) { deleteMyReview(reviewId: $id) }', {
      'id': id,
    });
  }

  Future<Map<String, dynamic>> sellerProfile() async {
    final data = await api.graphql(
      'query { mySellerProfile { id name bio sellerType phone storeAddress opensAt closesAt location { state stateCode city district } } }',
    );
    return objectOf(data['mySellerProfile']);
  }

  Future<void> updateSellerProfile(Map<String, dynamic> input) async {
    await api.graphql(
      r'mutation($input: SellerProfileInput!) { updateMySellerProfile(input: $input) { id } }',
      {'input': input},
    );
  }

  Future<Map<String, dynamic>> sellerSettings() async {
    final data = await api.graphql(
      'query { mySellerSettings { newInquiry listingStatus performance autoRenew showPhone vacation } }',
    );
    return objectOf(data['mySellerSettings']);
  }

  Future<Map<String, dynamic>> updateSellerSettings(
    Map<String, dynamic> input,
  ) async {
    final data = await api.graphql(
      r'mutation($input: SellerSettingsInput!) { updateMySellerSettings(input: $input) { newInquiry listingStatus performance autoRenew showPhone vacation } }',
      {'input': input},
    );
    return objectOf(data['updateMySellerSettings']);
  }

  static const savedSearchFields =
      'id name criteria alertsEnabled active createdAt';
  Future<List<Map<String, dynamic>>> savedSearches() async {
    final data = await api.graphql(
      'query { mySavedSearches { $savedSearchFields } }',
    );
    return listOfObjects(data['mySavedSearches']);
  }

  Future<void> saveSearch(String name, Map<String, dynamic> criteria) async {
    await api.graphql(
      r'mutation($input: SavedSearchInput!) { saveSearch(input: $input) { id } }',
      {
        'input': {'name': name, 'criteria': criteria, 'alertsEnabled': true},
      },
    );
  }

  Future<void> searchAlerts(String id, bool enabled) async {
    await api.graphql(
      r'mutation($id: ID!, $enabled: Boolean!) { updateSavedSearchAlerts(id: $id, enabled: $enabled) { id } }',
      {'id': id, 'enabled': enabled},
    );
  }

  Future<void> deleteSearch(String id) async {
    await api.graphql(r'mutation($id: ID!) { deleteSavedSearch(id: $id) }', {
      'id': id,
    });
  }

  Future<Map<String, dynamic>> profile() async {
    final data = await api.graphql(
      'query { me { id name email phone bio avatarUrl location { countryCode state stateCode city district } } }',
    );
    return objectOf(data['me']);
  }

  Future<void> updateProfile(Map<String, dynamic> input) async {
    await api.graphql(
      r'mutation($input: AccountProfileInput!) { updateMyProfile(input: $input) { id } }',
      {'input': input},
    );
  }

  Future<void> changePassword(String current, String password) async {
    await api.graphql(
      r'mutation($current: String!, $password: String!) { changeMyPassword(currentPassword: $current, newPassword: $password) }',
      {'current': current, 'password': password},
    );
  }

  Future<void> requestDeletion(String confirmation, String password) async {
    await api.graphql(
      r'mutation($confirmation: String!, $password: String!) { requestMyAccountDeletion(confirmation: $confirmation, currentPassword: $password) }',
      {'confirmation': confirmation, 'password': password},
    );
  }

  Future<void> deactivateAccount() async {
    await api.graphql('mutation MobileDeactivate { deactivateMyAccount }');
  }

  Future<void> closeAccount(String confirmation, String password) async {
    await api.graphql(
      r'mutation($confirmation: String!, $password: String!) { closeMyAccount(confirmation: $confirmation, currentPassword: $password) }',
      {'confirmation': confirmation, 'password': password},
    );
  }

  Future<List<int>> downloadActivity() =>
      api.getBytes('/api/v1/auth/activity-export/');

  Future<void> report(
    String type,
    String id,
    String reason,
    String statement,
  ) async {
    await api.graphql(
      r'mutation($input: ReportInput!) { createReport(input: $input) { id status } }',
      {
        'input': {
          'targetType': type,
          'targetId': id,
          'reason': reason,
          'statement': statement,
        },
      },
    );
  }

  Future<void> setBlocked(String conversationId, bool blocked) async {
    final operation = blocked
        ? 'blockConversationUser'
        : 'unblockConversationUser';
    await api.graphql(
      'mutation(\$id: ID!) { $operation(conversationId: \$id) { id blocked } }',
      {'id': conversationId},
    );
  }

  Future<List<Map<String, dynamic>>> supportTickets({int offset = 0}) async {
    final data = await api.graphql(
      r'query($offset:Int!){ mySupportTickets(limit:25,offset:$offset){ id reference subject category status createdAt updatedAt } }',
      {'offset': offset},
    );
    return listOfObjects(data['mySupportTickets']);
  }

  Future<Map<String, dynamic>> supportTicket(
    String id, {
    int offset = 0,
  }) async {
    final data = await api.graphql(
      r'query($id:ID!,$offset:Int!){supportTicket(id:$id,messageOffset:$offset){id reference subject status messagesHasMore messages { id senderName body createdAt attachmentUrl }}}',
      {'id': id, 'offset': offset},
    );
    return objectOf(data['supportTicket']);
  }

  Future<String> createTicket(
    String subject,
    String category,
    String message,
  ) async {
    final data = await api.graphql(
      r'mutation($input:CreateSupportTicketInput!){createSupportTicket(input:$input){id}}',
      {
        'input': {'subject': subject, 'category': category, 'message': message},
      },
    );
    return textOf(objectOf(data['createSupportTicket'])['id']);
  }

  Future<void> replyTicket(
    String id,
    String message, {
    String? uploadId,
  }) async {
    await api.graphql(
      r'mutation($id:ID!,$message:String!,$upload:ID){replySupportTicket(ticketId:$id,message:$message,uploadId:$upload){id}}',
      {'id': id, 'message': message, 'upload': uploadId},
    );
  }

  Future<void> resetPassword(String token, String password) async {
    await api.post('/api/v1/auth/password-reset/confirm/', {
      'token': token,
      'password': password,
    });
  }

  Future<void> resendVerification(String id) async {
    await api.post('/api/v1/auth/resend-verification/', {'userId': id});
  }

  Future<Map<String, dynamic>> googleNativeStatus() =>
      api.get('/api/v1/auth/google/native/');

  Future<Map<String, dynamic>> googleNativeSignIn(
    String idToken, {
    required bool terms,
  }) => api.post('/api/v1/auth/google/native/', {
    'idToken': idToken,
    'terms': terms,
    'countryCode': countryCode,
  });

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
      'countryCode': countryCode,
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

  Future<void> requestAccountRecovery(String email) async {
    await api.post('/api/v1/auth/account-recovery/request/', {
      'email': email.trim(),
    });
  }

  Future<void> confirmAccountRecovery(String email, String code) async {
    await api.post('/api/v1/auth/account-recovery/confirm/', {
      'email': email.trim(),
      'code': code.trim(),
    });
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
    double? minPrice,
    double? maxPrice,
    String condition = '',
    String sellerType = '',
    bool verifiedOnly = false,
    String? cursor,
  }) async {
    final data = await api.get(
      '/api/v1/search/listings/',
      query: {
        'countryCode': countryCode,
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
        'minPrice': ?minPrice,
        if (condition.isNotEmpty) 'condition': condition,
        if (sellerType.isNotEmpty) 'sellerType': sellerType,
        if (verifiedOnly) 'verifiedOnly': 'true',
        'cursor': ?cursor,
      },
    );
    return SearchPage(
      items: listOfObjects(
        data['results'] ?? data['items'],
      ).map((row) => MarketListing.fromJson(row, publicSearch: true)).toList(),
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
      'query MobileRecent { recentListings(limit: 16, countryCode: "$countryCode") '
      '{ $listingFields } }',
    );
    return listOfObjects(
      data['recentListings'],
    ).map(MarketListing.fromJson).toList();
  }

  Future<List<MarketListing>> featured() async {
    final data = await api.graphql(
      'query MobileFeatured { featuredListings(limit: 8, countryCode: "$countryCode") '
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

  Future<List<MarketConversation>> conversations({
    bool includeArchived = false,
  }) async {
    final data = await api.get(
      '/api/v1/messaging/conversations/',
      query: {'limit': 50, if (includeArchived) 'includeArchived': 'true'},
    );
    return listOfObjects(
      data['results'],
    ).map(MarketConversation.fromJson).toList();
  }

  Future<void> archiveConversation(String id, bool archived) async {
    await api.graphql(
      r'mutation($id: ID!, $archived: Boolean!) { archiveConversation(conversationId: $id, archived: $archived) { id } }',
      {'id': id, 'archived': archived},
    );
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

  Future<List<MarketMessage>> messages(
    String id, {
    String? before,
    String? beforeId,
  }) async {
    final data = await api.get(
      '/api/v1/messaging/conversations/$id/messages/',
      query: {
        'limit': 50,
        if (before != null && before.isNotEmpty) 'before': before,
        if (beforeId != null && beforeId.isNotEmpty) 'beforeId': beforeId,
      },
    );
    return listOfObjects(data['results']).map(MarketMessage.fromJson).toList();
  }

  Future<MarketMessage> sendMessage(
    String id,
    String message, {
    String? uploadId,
  }) async {
    final data = await api.post(
      '/api/v1/messaging/conversations/$id/messages/',
      {'text': message.trim(), if (uploadId != null) 'uploadId': uploadId},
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
        ? 'Gostaria de fazer uma oferta de ${money(amount, currency: textOf(market['currency'], 'BRL'))}.'
        : 'I would like to make an offer of ${money(amount, currency: textOf(market['currency'], 'BRL'))}.';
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

  Future<Map<String, dynamic>> deliveryProgress(String orderId) async {
    final response = await api.get(
      '/api/v1/delivery/orders/${Uri.encodeComponent(orderId)}/progress/',
    );
    if (response['order_id'] != orderId) {
      throw MarketliftFailure('Delivery progress is unavailable.');
    }
    return response;
  }

  Future<List<Map<String, dynamic>>> orders({bool seller = false}) async {
    final field = seller ? 'mySellerOrders' : 'myOrders';
    final data = await api.graphql(
      'query MobileOrders { $field(offset: 0, limit: 50) { '
      'id reference status fulfillmentMethod totalCents currency '
      'createdAt paidAt listingSnapshot payment { status checkoutData } shipment { status trackingCode carrier deliveryPin } '
      '} }',
    );
    return listOfObjects(data[field]);
  }

  Future<void> configureCommerce(Map<String, dynamic> input) async {
    await api.graphql(
      r'mutation($listingId: ID!, $checkoutEnabled: Boolean!, $stockQuantity: Int!, $shippingEnabled: Boolean!, $localDeliveryEnabled: Boolean!, $pickupEnabled: Boolean!, $packageWeightGrams: Int, $packageLengthCm: Int, $packageWidthCm: Int, $packageHeightCm: Int) { configureListingCommerce(listingId: $listingId, checkoutEnabled: $checkoutEnabled, stockQuantity: $stockQuantity, shippingEnabled: $shippingEnabled, localDeliveryEnabled: $localDeliveryEnabled, pickupEnabled: $pickupEnabled, packageWeightGrams: $packageWeightGrams, packageLengthCm: $packageLengthCm, packageWidthCm: $packageWidthCm, packageHeightCm: $packageHeightCm) }',
      input,
    );
  }

  Future<void> refreshOrderPayment(String id) async {
    await api.graphql(
      r'mutation($id: ID!) { refreshMyOrderPayment(orderId: $id) { id status } }',
      {'id': id},
    );
  }

  Future<void> openDispute(String id, String reason, String description) async {
    await api.graphql(
      r'mutation($id: ID!, $reason: String!, $description: String!) { openCommerceDispute(orderId: $id, reason: $reason, description: $description) { id status } }',
      {'id': id, 'reason': reason, 'description': description},
    );
  }

  Future<void> processOrder(String id) async {
    await api.graphql(
      r'mutation($id: ID!) { markCommerceOrderProcessing(orderId: $id) { id status } }',
      {'id': id},
    );
  }

  Future<void> shipOrder(String id, String carrier, String tracking) async {
    await api.graphql(
      r'mutation($id: ID!, $carrier: String!, $tracking: String!) { markCommerceOrderShipped(orderId: $id, carrier: $carrier, trackingCode: $tracking) { id status } }',
      {'id': id, 'carrier': carrier, 'tracking': tracking},
    );
  }

  Future<Map<String, dynamic>> sellerPayments() async {
    return api.graphql(
      'query { mySellerPaymentAccount { provider status setupState payoutDestinationMasked payoutsEnabled kycUrl } mySellerWallet { pendingCents availableCents payoutRequestedCents paidOutCents currency } mySellerPayoutSetupOptions { provider payoutMethods onboardingType requiresProviderVerification } }',
    );
  }

  Future<Map<String, dynamic>> activatePayments() async {
    final data = await api.graphql(
      'mutation { activateSellerPayments(recipient: {}, payoutMethod: "bank_account") { provider status setupState payoutsEnabled kycUrl } }',
    );
    return objectOf(data['activateSellerPayments']);
  }

  Future<void> withdrawBalance() async {
    await api.graphql(
      'mutation { withdrawSellerBalance { transferId amountCents status } }',
    );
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

  Future<Map<String, dynamic>> ownedListing(String id) async {
    final data = await api.graphql('query { myListings { $listingFields } }');
    return listOfObjects(data['myListings']).firstWhere(
      (item) => textOf(item['id']) == id,
      orElse: () => throw MarketliftFailure('Listing unavailable.'),
    );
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

  Future<void> deleteListing(String id) async {
    await api.graphql(
      r'mutation MobileDeleteListing($id: ID!) { deleteMyListing(listingId: $id) }',
      {'id': id},
    );
  }

  Future<Map<String, dynamic>> sellingSummary() async {
    final data = await api.graphql(
      'query MobileSellingSummary { mySellingDashboard { '
      'active drafts underReview views messages '
      'plan { name code used limit } } }',
    );
    return objectOf(data['mySellingDashboard']);
  }

  Future<Map<String, dynamic>?> deliveryRider() async {
    final data = await api.graphql(
      'query MobileRider { myDeliveryRider { id userId name active } }',
    );
    if (data['myDeliveryRider'] == null) return null;
    return objectOf(data['myDeliveryRider']);
  }

  Future<List<Map<String, dynamic>>> deliveryOrders() async {
    final data = await api.graphql(
      'query MobileDeliveries { myDeliveryOrders(offset: 0, limit: 50) { '
      'id reference status shippingAddress listingSnapshot } }',
    );
    return listOfObjects(data['myDeliveryOrders']);
  }

  Future<void> startDelivery(String orderId) async {
    await api.graphql(
      r'mutation MobileStartDelivery($id: ID!) { startCommerceDelivery(orderId: $id) { id status } }',
      {'id': orderId},
    );
  }

  Future<void> confirmDeliveryPin(String orderId, String pin) async {
    await api.graphql(
      r'mutation MobileConfirmDelivery($id: ID!, $pin: String!) { '
      r'confirmCommerceRiderDeliveryPin(orderId: $id, deliveryPin: $pin) { id status } }',
      {'id': orderId, 'pin': pin},
    );
  }

  Future<List<Map<String, dynamic>>> categories() async {
    final data = await api.graphql(
      'query MobileCategories { categories { id name active minimumImages '
      'condition { enabled required options } '
      'subcategories { id name active minimumImages '
      'subcategories { id name active minimumImages '
      'subcategories { id name active minimumImages } } } } }',
    );
    _categoryTree = listOfObjects(data['categories']);
    return _categoryTree;
  }

  /// Individual category schemas include subcategory fields, pricing and
  /// dependent option metadata. The root categories query is only a summary.
  Future<Map<String, dynamic>> categoryDetails(String id) async {
    final data = await api.graphql(
      r'query MobileCategory($id: String!) { category(id: $id) { '
      'id name active minimumImages schemaVersion pricing { mode label placeholder } '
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

  Future<List<Map<String, dynamic>>> brazilStates({String? countryCode}) async {
    final data = await api.get(
      '/api/v1/locations/states/',
      query: {'countryCode': countryCode ?? this.countryCode},
    );
    return listOfObjects(data['states']);
  }

  Future<List<String>> brazilCities(
    String state, {
    String query = '',
    String? countryCode,
  }) async {
    if (state.isEmpty) return const [];
    final data = await api.get(
      '/api/v1/locations/cities/',
      query: {
        'countryCode': countryCode ?? this.countryCode,
        'state': state,
        'q': query.trim(),
        'limit': 100,
      },
    );
    return (data['cities'] as List<dynamic>? ?? const [])
        .map((city) => city is String ? city : textOf(objectOf(city)['name']))
        .where((name) => name.isNotEmpty)
        .toList();
  }

  Future<Map<String, dynamic>> verificationOverview() async {
    final data = await api.graphql(
      'query { sellerVerificationOverview { tier1 { id status decisionNote identityMasked } tier2 { id status verificationUrl decisionNote } detailsAvailable paymentsAvailable paymentIdentityVerified } }',
    );
    return objectOf(data['sellerVerificationOverview']);
  }

  Future<Map<String, dynamic>> startPaymentVerification() async {
    final data = await api.graphql(
      'mutation { startPaymentIdentityVerification(consent: true) { id status verificationUrl } }',
    );
    return objectOf(data['startPaymentIdentityVerification']);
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
          'identityNumber': cpf.trim(),
          'identityType': textOf(market['identityKey'], 'cpf'),
          'consent': true,
          'birthDate': birthDate,
          'countryCode': countryCode,
        },
      },
    );
    return objectOf(data['submitSellerVerification']);
  }

  Future<Map<String, dynamic>> listingCommerce(String listingId) async {
    final data = await api.graphql(
      r'query MobileListingCommerce($id: String!) { '
      r'listingCommerce(listingId: $id) { '
      'currency checkoutEnabled sellerCheckoutEnabled fulfillmentMethods stockQuantity reasons packageWeightGrams packageLengthCm packageWidthCm packageHeightCm } }',
      {'id': listingId},
    );
    return objectOf(data['listingCommerce']);
  }

  Future<Map<String, dynamic>> checkoutQuote(
    String listingId,
    String fulfillmentMethod,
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
    final maximum = nativeUploadMaxBytes(purpose);
    final length = await file.length();
    if (length <= 0 || length > maximum) {
      throw MarketliftFailure(
        'Choose a non-empty file up to ${maximum ~/ (1024 * 1024)} MB.',
      );
    }
    final bytes = await file.readAsBytes();
    if (bytes.length != length || bytes.length > maximum) {
      throw MarketliftFailure('The selected file changed. Choose it again.');
    }
    final mime = nativeUploadMime(bytes, purpose);
    if (mime == null) {
      throw MarketliftFailure(
        'This file format is not supported. Choose a compatible image or file.',
      );
    }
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
    String? stateCode,
    bool negotiable = false,
    String condition = '',
    Map<String, dynamic> attributes = const {},
    String district = '',
    bool priceOptional = false,
    String? listingId,
    String? listingCountryCode,
    int existingImageCount = 0,
    Map<String, dynamic> verifiedLocation = const {},
    XFile? video,
    bool removeVideo = false,
  }) async {
    final effectiveCountry = listingId == null
        ? countryCode
        : listingCountryCode;
    if (effectiveCountry == null || effectiveCountry.isEmpty) {
      throw MarketliftFailure(
        'Reload this listing before editing its location.',
      );
    }
    final limits = photoLimits(category);
    if (!priceOptional && price <= 0) {
      throw MarketliftFailure('This category requires a valid price.');
    }
    final count = photos.isEmpty && listingId != null
        ? existingImageCount
        : photos.length;
    if (!limits.accepts(count)) {
      throw MarketliftFailure(
        'Choose ${limits.minimum} to ${limits.maximum} photos.',
      );
    }
    final ids = <String>[];
    String? videoId;
    try {
      for (final file in photos) {
        ids.add(await upload(file, 'listing_image'));
      }
      if (video != null) videoId = await upload(video, 'listing_video');
      final operation = listingId == null
          ? 'createAndPublishListing'
          : 'updateListing';
      final data = await api.graphql(
        listingId == null
            ? 'mutation MobilePublish(\$input: ListingInput!) { $operation(input: \$input) { $listingFields } }'
            : 'mutation MobileEdit(\$id: ID!, \$input: ListingInput!) { $operation(listingId: \$id, input: \$input) { $listingFields } }',
        {
          if (listingId != null) 'id': listingId,
          'input': {
            'categoryId': category,
            if (verifiedLocation['locationToken'] != null)
              'locationToken': verifiedLocation['locationToken'],
            if (verifiedLocation['latitude'] != null)
              'latitude': verifiedLocation['latitude'],
            if (verifiedLocation['longitude'] != null)
              'longitude': verifiedLocation['longitude'],
            'title': title.trim(),
            'description': description.trim(),
            'countryCode': effectiveCountry,
            'state': state.trim(),
            'stateCode': (stateCode ?? state).trim(),
            'city': city.trim(),
            'price': priceOptional && price <= 0 ? null : price,
            'negotiable': negotiable,
            'condition': condition,
            'district': district.trim(),
            if (ids.isNotEmpty) 'imageUploadIds': ids,
            if (videoId != null) 'videoUploadId': videoId,
            if (removeVideo && videoId == null) 'removeVideo': true,
            'attributes': attributes,
          },
        },
      );
      return MarketListing.fromJson(objectOf(data[operation]));
    } catch (_) {
      for (final id in [...ids, ?videoId]) {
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
