/// Hosted payment handoffs never accept arbitrary URLs or app schemes.
bool isPaymentLink(Uri uri) =>
    uri.scheme == 'https' &&
    uri.userInfo.isEmpty &&
    uri.port == 443 &&
    const {
      'checkout.stripe.com',
      'billing.stripe.com',
      'checkout.paystack.com',
      'paystack.com',
    }.contains(uri.host);

/// Listing checkout must use the provider for the listing's own market.
bool isListingCheckoutLink(Uri uri, String countryCode) {
  if (!isPaymentLink(uri)) return false;
  return switch (countryCode) {
    'GH' => uri.host == 'checkout.paystack.com',
    'BR' => uri.host == 'checkout.stripe.com',
    _ => false,
  };
}
