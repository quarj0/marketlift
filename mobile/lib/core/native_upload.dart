/// Match the backend upload contract before allocating or preparing an object.
/// The server still validates full file content and authoritative size.
int nativeUploadMaxBytes(String purpose) => switch (purpose) {
  'avatar' || 'category_image' => 5 * 1024 * 1024,
  'listing_video' => 50 * 1024 * 1024,
  'verification_document' ||
  'report_evidence' ||
  'support_attachment' => 15 * 1024 * 1024,
  _ => 10 * 1024 * 1024,
};

String? nativeUploadMime(List<int> bytes, String purpose) {
  bool at(int offset, List<int> signature) {
    if (bytes.length < offset + signature.length) return false;
    for (var index = 0; index < signature.length; index++) {
      if (bytes[offset + index] != signature[index]) return false;
    }
    return true;
  }

  if (purpose == 'listing_video') {
    return at(4, [0x66, 0x74, 0x79, 0x70]) ? 'video/mp4' : null;
  }
  if (at(0, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return 'image/png';
  }
  if (at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50]))
    return 'image/webp';
  if (at(0, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]) ||
      at(0, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))
    return 'image/gif';
  if ([
        'verification_document',
        'report_evidence',
        'support_attachment',
      ].contains(purpose) &&
      at(0, [0x25, 0x50, 0x44, 0x46, 0x2d]))
    return 'application/pdf';
  return null;
}
