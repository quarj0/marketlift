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
