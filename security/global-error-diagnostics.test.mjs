import test from 'node:test';
import assert from 'node:assert/strict';
import { globalErrorDiagnosticTags, safeErrorDigest, safeErrorEventId } from '../src/lib/global-error-diagnostics.ts';

test('coarse diagnostic tags classify routes, browser and viewport without raw input', () => {
  assert.deepEqual(globalErrorDiagnosticTags({
    pathname: '/selling/listings/new',
    userAgent: 'Mozilla/5.0 Android SamsungBrowser/27.0 model-id-do-not-record',
    viewportWidth: 390,
    buildId: '11111111-1111-4111-8111-111111111111',
    release: '973abe2638dbb1d80e972737fc33175d0b609138',
    digest: '536285471',
  }), {
    diagnostic_kind: 'global_error',
    route_category: 'listing_create',
    browser_family: 'samsung_internet',
    viewport_bucket: 'mobile',
    marketlift_build: '11111111-1111-4111-8111-111111111111',
    marketlift_release: '973abe2638dbb1d80e972737fc33175d0b609138',
    error_digest: '536285471',
  });
});
test('dynamic identifiers, raw UA, invalid IDs and malformed digests are not retained', () => {
  assert.deepEqual(globalErrorDiagnosticTags({
    pathname: '/selling/listings/customer-record-id/edit',
    userAgent: 'unrecognized private device',
    viewportWidth: 1200,
    buildId: 'not-a-build-id',
    release: 'secret=not-a-revision',
    digest: 'token=not-a-digest',
  }), {
    diagnostic_kind: 'global_error',
    route_category: 'listing_edit',
    browser_family: 'other',
    viewport_bucket: 'desktop',
  });
  assert.equal(safeErrorEventId('1234567890abcdef1234567890abcdef'), '1234567890abcdef1234567890abcdef');
  assert.equal(safeErrorEventId('unknown-or-untrusted'), undefined);
  assert.equal(safeErrorDigest('123456789'), '123456789');
  assert.equal(safeErrorDigest('user@example.invalid'), undefined);
});

import { captureGlobalErrorReference, classifyGlobalError, scrubGlobalErrorEvent, retryGlobalError } from '../src/lib/global-error-diagnostics.ts';

test('configured capture, no client, exception, invalid ID, and missing digest preserve recovery', () => {
  const error = Object.assign(new Error('secret=private'), {digest: '12345'});
  const valid = '1234567890abcdef1234567890abcdef';
  assert.equal(captureGlobalErrorReference(error, () => valid), valid);
  assert.equal(captureGlobalErrorReference(error, undefined), '12345');
  assert.equal(captureGlobalErrorReference(error, () => 'bad'), '12345');
  assert.equal(captureGlobalErrorReference(error, () => { throw new Error('telemetry failure') }), '12345');
  assert.equal(captureGlobalErrorReference(new Error('private message'), undefined), undefined);
  assert.equal(classifyGlobalError(new TypeError('Failed to fetch dynamically imported module: private-token')), 'chunk_load');
  assert.equal(classifyGlobalError(new Error('Hydration failed: private-data')), 'hydration');
  assert.equal(classifyGlobalError(new Error('private data')), 'runtime');
});

test('root-boundary telemetry removes all unapproved fields, raw exception text and dynamic stack data', () => {
  const raw = 'SECRET_CUSTOMER_DATA';
  const event = {
    event_id: '1234567890abcdef1234567890abcdef',
    timestamp: 1798111800,
    request: {url: 'https://marketlift.com.br/selling/listings/' + raw, headers: {authorization: raw}, data: raw, cookies: raw},
    user: {email: raw, id: raw, ip_address: raw},
    extra: {raw},
    message: raw,
    breadcrumbs: [{message: raw}],
    transaction: raw,
    release: raw,
    contexts: {browser: {name: raw}},
    fingerprint: [raw],
    debug_meta: {images: [{code_file: raw}]},
    tags: {...globalErrorDiagnosticTags({pathname: '/selling/listings/new', userAgent: 'Firefox/1 ' + raw, viewportWidth: 390}), failure_kind: 'chunk_load', untrusted: raw, marketlift_release: raw},
    exception: {values: [{
      type: raw, value: raw,
      mechanism: {data: {raw}},
      stacktrace: {frames: [
        {filename: 'https://outside.invalid/assets/main-' + raw + '.js'},
        {filename: '/selling/listings/' + raw, vars: {raw}, context_line: raw},
        {filename: 'https://marketlift.com.br/_next/static/chunks/main-a1234567.js?' + raw, lineno: 42, colno: 9, function: raw, vars: {raw}, context_line: raw},
      ]},
    }]},
  };
  const clean = scrubGlobalErrorEvent(event);
  assert.deepEqual(clean, {
    type: undefined, event_id: event.event_id, timestamp: event.timestamp, platform: 'javascript', level: 'error',
    tags: {diagnostic_kind: 'global_error', route_category: 'listing_create', browser_family: 'firefox', viewport_bucket: 'mobile', failure_kind: 'chunk_load'},
    transaction: 'listing_create',
    exception: {values: [{type: 'Error', value: 'chunk_load', stacktrace: {frames: [{filename: '/_next/static/chunks/main-a1234567.js', lineno: 42, colno: 9}]}}]},
  });
  assert.equal(JSON.stringify(clean).includes(raw), false);
});

test('actual Sentry Browser SDK transport carries the displayed reference without private event data', async () => {
  const {createRequire} = await import('node:module');
  const require = createRequire(import.meta.resolve('@sentry/nextjs/package.json'));
  const Sentry = require('@sentry/browser');
  const {sentryDataCollection} = await import('../src/lib/sentry-privacy.ts');
  const envelopes = [];
  Sentry.init({
    dsn: 'https://1234567890abcdef1234567890abcdef@example.invalid/1',
    defaultIntegrations: false,
    transport: () => ({
      send: async (envelope) => { envelopes.push(envelope); return {statusCode: 200}; },
      flush: async () => true,
    }),
    dataCollection: sentryDataCollection,
    beforeSend: (event) => scrubGlobalErrorEvent(event),
    sendClientReports: false,
  });
  const privateData = 'CUSTOMER_PRIVATE_SENTINEL';
  const error = new TypeError(privateData);
  error.stack = 'TypeError: ' + privateData + '\n at test (https://marketlift.com.br/_next/static/chunks/main-a1234567.js?secret=' + privateData + ':2:3)';
  const id = captureGlobalErrorReference(error, () => Sentry.withScope(scope => {
    scope.setTags({diagnostic_kind: 'global_error', route_category: 'listing_create', failure_kind: 'runtime'});
    scope.setUser({email: privateData});
    scope.setExtra('private', privateData);
    return Sentry.captureException(error);
  }));
  assert.equal(await Sentry.flush(1000), true);
  assert.equal(envelopes.length, 1);
  const payload = envelopes[0][1][0][1];
  assert.equal(payload.event_id, id);
  assert.equal(payload.sdk.settings.infer_ip, 'never');
  assert.equal(payload.exception.values[0].type, 'TypeError');
  assert.equal(payload.exception.values[0].stacktrace.frames[0].filename, '/_next/static/chunks/main-a1234567.js');
  assert.equal(JSON.stringify(envelopes).includes(privateData), false);
  await Sentry.close(1000);
});

test('explicit retry reloads only failed module imports, otherwise keeps the existing reset', () => {
  let reloads = 0;
  let resets = 0;
  const reload = () => { reloads++; };
  const reset = () => { resets++; };
  const errors = [
    new TypeError('Failed to fetch dynamically imported module: /asset.js'),
    new TypeError('error loading dynamically imported module: /asset.js'),
    new TypeError('Importing a module script failed.'),
    Object.assign(new Error('Loading chunk 123 failed'), {name: 'ChunkLoadError'}),
  ];
  for (const error of errors) retryGlobalError(error, reset, reload);
  assert.equal(reloads, errors.length);
  retryGlobalError(new Error('Network request failed'), reset, reload);
  retryGlobalError(new Error('Hydration failed'), reset, reload);
  retryGlobalError(new Error('Ordinary render error'), reset, reload);
  assert.equal(resets, 3);
  assert.equal(reloads, errors.length);
});
