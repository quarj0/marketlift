/// Base URL of the Marketlift HTTP API, shared by the client and the media
/// resolver.
const marketliftApiBaseUrl = String.fromEnvironment(
  'MARKETLIFT_API_URL',
  defaultValue: 'https://api.marketlift.com.br',
);

/// Public web origin. The backend trusts it for CSRF and websocket origin
/// checks, and it serves the web app's own static artwork.
const marketliftWebOrigin = String.fromEnvironment(
  'MARKETLIFT_WEBSOCKET_ORIGIN',
  defaultValue: 'https://marketlift.com.br',
);

String _withoutTrailingSlash(String value) =>
    value.replaceAll(RegExp(r'/+$'), '');

/// GraphQL returns upload paths such as `/api/v1/uploads/<id>/variants/detail/`.
/// Image widgets need an absolute URL on the API host.
String resolveMarketliftMediaUrl(String url) {
  final value = url.trim();
  if (value.isEmpty) return value;
  if (RegExp(r'^https?://', caseSensitive: false).hasMatch(value)) return value;
  return '${_withoutTrailingSlash(marketliftApiBaseUrl)}/'
      '${value.replaceFirst(RegExp(r'^/+'), '')}';
}

/// Static files from the web app (`/images/...`) live on the public site,
/// not on the API host.
String resolveMarketliftWebAsset(String path) =>
    '${_withoutTrailingSlash(marketliftWebOrigin)}/'
    '${path.replaceFirst(RegExp(r'^/+'), '')}';
