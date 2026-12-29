import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:image_picker/image_picker.dart';
import 'package:marketlift_mobile/core/marketlift_api.dart';
import 'package:marketlift_mobile/core/native_upload.dart';
import 'package:marketlift_mobile/data/marketlift_repository.dart';

const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00];

class UploadApi extends MarketliftApi {
  final prepared = <Map<String, dynamic>>[];
  List<int>? uploaded;
  String? mime;
  int complete = 0;
  int published = 0;
  bool failUpload = false;
  final deleted = <String>[];
  final submittedAssets = <List<dynamic>>[];

  @override
  Future<Map<String, dynamic>> post(
    String path,
    Map<String, dynamic> payload,
  ) async {
    if (path.endsWith('/prepare/')) {
      prepared.add(payload);
      return {
        'upload': {'id': 'asset-${prepared.length}'},
        'target': {
          'url': 'https://storage.example.test/signed',
          'method': 'PUT',
        },
      };
    }
    if (path.endsWith('/complete/')) complete++;
    return {};
  }

  @override
  Future<void> uploadBytes(
    String url,
    List<int> bytes, {
    required String method,
    required Map<String, String> headers,
    Map<String, String> fields = const {},
    required String contentType,
  }) async {
    if (failUpload) throw MarketliftFailure('Upload interrupted');
    uploaded = bytes;
    mime = contentType;
  }

  @override
  Future<dynamic> request(
    String method,
    String path, {
    Object? body,
    Map<String, dynamic>? query,
    bool csrf = true,
  }) async {
    if (method == 'DELETE') deleted.add(path);
    return {};
  }

  @override
  Future<Map<String, dynamic>> graphql(
    String document, [
    Map<String, dynamic> variables = const {},
  ]) async {
    if (document.contains('MobileCategories'))
      return {
        'categories': [
          {
            'id': 'electronics',
            'subcategories': [
              {'id': 'flash-drives', 'minimumImages': 1},
            ],
          },
        ],
      };
    if (document.contains('MobilePublish')) {
      published++;
      submittedAssets.add(
        List.of((variables['input'] as Map)['imageUploadIds'] as List),
      );
      return {
        'createAndPublishListing': {
          'id': 'listing-$published',
          'slug': 'flash-drive-$published',
        },
      };
    }
    return {};
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('native media type and purpose caps match server policy', () {
    expect(nativeUploadMaxBytes('listing_image'), 10 * 1024 * 1024);
    expect(nativeUploadMaxBytes('avatar'), 5 * 1024 * 1024);
    expect(nativeUploadMime(png, 'listing_image'), 'image/png');
    expect(nativeUploadMime([0xff, 0xd8, 0xff], 'avatar'), 'image/jpeg');
    expect(
      nativeUploadMime([0x47, 0x49, 0x46, 0x38, 0x39, 0x61], 'listing_image'),
      'image/gif',
    );
    expect(
      nativeUploadMime([
        0x52,
        0x49,
        0x46,
        0x46,
        0,
        0,
        0,
        0,
        0x57,
        0x45,
        0x42,
        0x50,
      ], 'listing_image'),
      'image/webp',
    );
    expect(nativeUploadMime([1, 2, 3], 'listing_image'), isNull);
    expect(
      nativeUploadMime([0x25, 0x50, 0x44, 0x46, 0x2d], 'listing_image'),
      isNull,
    );
  });

  test(
    'actual bytes determine upload MIME before prepare, invalid files never reserve storage',
    () async {
      final api = UploadApi();
      final repo = MarketliftRepository(api);
      final valid = XFile.fromData(
        Uint8List.fromList(png),
        name: 'incorrect.jpg',
      );
      expect(await repo.upload(valid, 'listing_image'), 'asset-1');
      expect(api.prepared.single['mimeType'], 'image/png');
      expect(api.prepared.single['size'], png.length);
      expect(api.uploaded, png);
      expect(api.complete, 1);
      final invalid = XFile.fromData(
        Uint8List.fromList([0, 1, 2]),
        name: 'fake.jpg',
      );
      await expectLater(
        repo.upload(invalid, 'listing_image'),
        throwsA(isA<MarketliftFailure>()),
      );
      expect(api.prepared.length, 1);
      final tooLarge = XFile.fromData(
        Uint8List(nativeUploadMaxBytes('avatar') + 1),
        name: 'huge.jpg',
      );
      await expectLater(
        repo.upload(tooLarge, 'avatar'),
        throwsA(isA<MarketliftFailure>()),
      );
      expect(api.prepared.length, 1);
    },
  );

  test(
    'raw R2 upload is length-bound, HTTPS-only, no redirects or session headers',
    () async {
      FlutterSecureStorage.setMockInitialValues({
        'marketlift.native.cookies': '{"s1":"private-session"}',
      });
      final requests = <RequestOptions>[];
      final dio = Dio()
        ..interceptors.add(
          InterceptorsWrapper(
            onRequest: (options, handler) {
              requests.add(options);
              handler.resolve(
                Response(requestOptions: options, data: {}, statusCode: 200),
              );
            },
          ),
        );
      final api = MarketliftApi(client: dio);
      await api.initialize();
      expect(api.cookieHeader, contains('private-session'));
      await api.uploadBytes(
        'https://storage.example.test/object?signature=synthetic',
        png,
        method: 'PUT',
        headers: {
          'Content-Type': 'image/png',
          'Cookie': 'bad',
          'Authorization': 'bad',
        },
        contentType: 'image/png',
      );
      final request = requests.single;
      final headers = request.headers.map(
        (key, value) => MapEntry(key.toLowerCase(), value),
      );
      expect(headers['content-length'].toString(), png.length.toString());
      expect(headers['content-type'], 'image/png');
      expect(headers.containsKey('cookie'), isFalse);
      expect(headers.containsKey('authorization'), isFalse);
      expect(request.followRedirects, isFalse);
      await expectLater(
        api.uploadBytes(
          'http://storage.example.test/object',
          png,
          method: 'PUT',
          headers: {},
          contentType: 'image/png',
        ),
        throwsA(isA<MarketliftFailure>()),
      );
      expect(requests.length, 1);
    },
  );

  test(
    'same-origin fallback carries csrf plus verified referer and known length',
    () async {
      FlutterSecureStorage.setMockInitialValues({
        'marketlift.native.cookies': '{"s1":"private-session"}',
      });
      final requests = <RequestOptions>[];
      final dio = Dio()
        ..interceptors.add(
          InterceptorsWrapper(
            onRequest: (options, handler) {
              requests.add(options);
              handler.resolve(
                Response(
                  requestOptions: options,
                  data: options.uri.path.endsWith('/csrf/')
                      ? {'csrfToken': 'csrf'}
                      : {},
                  statusCode: 200,
                ),
              );
            },
          ),
        );
      final api = MarketliftApi(client: dio);
      await api.initialize();
      await api.uploadBytes(
        '/api/v1/uploads/asset/content/',
        png,
        method: 'PUT',
        headers: {},
        contentType: 'image/png',
      );
      final request = requests.last;
      final headers = request.headers.map(
        (key, value) => MapEntry(key.toLowerCase(), value),
      );
      expect(headers['x-csrftoken'], 'csrf');
      expect(headers['cookie'], 's1=private-session');
      expect(headers['referer'], '${MarketliftApi.websocketOrigin}/');
      expect(headers['content-length'].toString(), png.length.toString());
    },
  );
  test(
    'failed upload can be retried; independent second listing uses a new asset',
    () async {
      final api = UploadApi()..failUpload = true;
      final repo = MarketliftRepository(api);
      await repo.categories();
      Future<String> publish(String title) async {
        final listing = await repo.publish(
          title: title,
          description: 'Synthetic listing',
          price: 12,
          category: 'flash-drives',
          city: 'São Paulo',
          state: 'SP',
          photos: [XFile.fromData(Uint8List.fromList(png), name: 'photo.png')],
        );
        return listing.id;
      }

      await expectLater(
        publish('First drive'),
        throwsA(isA<MarketliftFailure>()),
      );
      expect(api.deleted, ['/api/v1/uploads/asset-1/']);
      expect(api.published, 0);
      api.failUpload = false;
      expect(await publish('First drive'), 'listing-1');
      expect(await publish('Second drive'), 'listing-2');
      expect(api.submittedAssets, [
        ['asset-2'],
        ['asset-3'],
      ]);
      expect(api.complete, 2);
    },
  );
}
