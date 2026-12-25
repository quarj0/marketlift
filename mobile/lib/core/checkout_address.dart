/// Address rules follow the listing's checkout currency/market, independently
/// of the country currently selected for browsing.
String? validateCheckoutAddress(String countryCode, String field, String raw) {
  final value = raw.trim();
  final ghana = countryCode == 'GH';
  if (ghana && (field == 'number' || field == 'zipCode')) return null;
  if (value.isEmpty) return 'Required';
  if (field == 'state') {
    if (!ghana && value.length != 2) return 'Use a two-letter state code';
    if (ghana && value.length > 80)
      return 'Use a region of at most 80 characters';
  }
  if (!ghana &&
      field == 'zipCode' &&
      value.replaceAll(RegExp(r'\D'), '').length != 8) {
    return 'Enter an eight-digit CEP';
  }
  return null;
}
