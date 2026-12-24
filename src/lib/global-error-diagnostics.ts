import type { ErrorEvent } from '@sentry/nextjs';

type DiagnosticInput = {
  pathname: string;
  viewportWidth: number;
  userAgent: string;
  buildId?: string;
  release?: string;
  digest?: unknown;
};

function routeCategory(pathname: string): string {
  const path = pathname.replace(/\/$/, '') || '/';
  if (path === '/selling/listings/new') return 'listing_create';
  if (/^\/selling\/listings\/[^/]+\/edit$/.test(path)) return 'listing_edit';
  if (path === '/selling/listings') return 'listing_manage';
  if (path === '/selling/start') return 'selling_start';
  if (path === '/login' || path === '/register') return 'auth';
  return 'other';
}

function browserFamily(userAgent: string): string {
  if (/SamsungBrowser\//.test(userAgent)) return 'samsung_internet';
  if (/Edg(?:A|iOS)?\//.test(userAgent)) return 'edge';
  if (/Firefox\/|FxiOS\//.test(userAgent)) return 'firefox';
  if (/Chrome\/|CriOS\/|Chromium\//.test(userAgent)) return 'chromium';
  if (/Safari\//.test(userAgent)) return 'safari';
  return 'other';
}

export function safeErrorDigest(value: unknown): string | undefined {
  return typeof value === 'string' && /^\d{1,20}$/.test(value) ? value : undefined;
}

export function safeErrorEventId(value: unknown): string | undefined {
  return typeof value === 'string' && /^[a-f0-9]{32}$/i.test(value) ? value : undefined;
}

/** New correlation tags contain no raw path, user-agent string or request data. */
export function globalErrorDiagnosticTags(input: DiagnosticInput): Record<string, string> {
  const tags: Record<string, string> = {
    diagnostic_kind: 'global_error',
    route_category: routeCategory(input.pathname),
    browser_family: browserFamily(input.userAgent),
    viewport_bucket: !Number.isFinite(input.viewportWidth) || input.viewportWidth <= 0
      ? 'unknown'
      : input.viewportWidth < 768 ? 'mobile' : input.viewportWidth < 1024 ? 'tablet' : 'desktop',
  };
  if (typeof input.buildId === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(input.buildId)) {
    tags.marketlift_build = input.buildId;
  }
  if (typeof input.release === 'string' && /^[a-f0-9]{7,64}$/i.test(input.release)) {
    tags.marketlift_release = input.release;
  }
  const digest = safeErrorDigest(input.digest);
  if (digest) tags.error_digest = digest;
  return tags;
}

const knownErrorTypes = new Set(['Error', 'TypeError', 'RangeError', 'ReferenceError', 'SyntaxError', 'URIError', 'EvalError', 'AbortError', 'ChunkLoadError', 'NetworkError']);
const knownRouteCategories = new Set(['listing_create', 'listing_edit', 'listing_manage', 'selling_start', 'auth', 'other']);
const knownBrowserFamilies = new Set(['samsung_internet', 'edge', 'firefox', 'chromium', 'safari', 'other']);
const knownViewportBuckets = new Set(['mobile', 'tablet', 'desktop', 'unknown']);
const knownFailureKinds = new Set(['chunk_load', 'hydration', 'network', 'runtime']);

/** Fixed categories only: never return the exception message. */
export function classifyGlobalError(error: Error): string {
  if (error.name === 'ChunkLoadError' || /loading chunk|failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed/i.test(error.message)) return 'chunk_load';
  if (/hydration failed|hydration mismatch|hydration error/i.test(error.message)) return 'hydration';
  if (error.name === 'NetworkError' || /failed to fetch|network request failed/i.test(error.message)) return 'network';
  return 'runtime';
}

type DiagnosticFrame = { filename?: string; abs_path?: string; lineno?: number; colno?: number };
function safeFrame(frame: DiagnosticFrame, trustedOrigin: string): DiagnosticFrame | undefined {
  // Only compiled static filenames with a bounded content hash. No raw
  // external host, route, query, fragment, source text or function names.
  const raw = frame.abs_path || frame.filename || '';
  let path: string;
  try {
    const url = new URL(raw, trustedOrigin);
    if (url.origin !== trustedOrigin) return undefined;
    path = url.pathname;
  }
  catch { return undefined; }
  if (!/^\/(?:_next\/static\/chunks|assets)\/(?:[A-Za-z0-9_-]{1,64}-)?[A-Za-z0-9_-]{8,64}\.js$/.test(path)) return undefined;
  return {
    filename: path,
    ...(Number.isSafeInteger(frame.lineno) && frame.lineno! > 0 ? { lineno: frame.lineno } : {}),
    ...(Number.isSafeInteger(frame.colno) && frame.colno! >= 0 ? { colno: frame.colno } : {}),
  };
}

/** Final allowlist for only our root-boundary capture. The SDK can add scope,
 * translations, HTTP metadata or contexts after the initial capture; none is
 * retained. Keep bounded static stack positions for incident correlation. */
export function scrubGlobalErrorEvent(event: ErrorEvent, trustedOrigin = 'https://marketlift.com.br'): ErrorEvent {
  const source = event.tags || {};
  const tags: Record<string, string> = { diagnostic_kind: 'global_error' };
  if (typeof source.route_category === 'string' && knownRouteCategories.has(source.route_category)) tags.route_category = source.route_category;
  if (typeof source.browser_family === 'string' && knownBrowserFamilies.has(source.browser_family)) tags.browser_family = source.browser_family;
  if (typeof source.viewport_bucket === 'string' && knownViewportBuckets.has(source.viewport_bucket)) tags.viewport_bucket = source.viewport_bucket;
  if (typeof source.failure_kind === 'string' && knownFailureKinds.has(source.failure_kind)) tags.failure_kind = source.failure_kind;
  if (typeof source.marketlift_build === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(source.marketlift_build)) tags.marketlift_build = source.marketlift_build;
  if (typeof source.marketlift_release === 'string' && /^[a-f0-9]{7,64}$/i.test(source.marketlift_release)) tags.marketlift_release = source.marketlift_release;
  const digest = safeErrorDigest(source.error_digest);
  if (digest) tags.error_digest = digest;
  const exception = event.exception?.values?.at(-1);
  const type = typeof exception?.type === 'string' && knownErrorTypes.has(exception.type) ? exception.type : 'Error';
  const frames = (exception?.stacktrace?.frames ?? []).slice(-20).map((frame) => safeFrame(frame, trustedOrigin)).filter((frame) => frame !== undefined);
  return {
    ...(safeErrorEventId(event.event_id) ? { event_id: event.event_id } : {}),
    ...(typeof event.timestamp === 'number' && Number.isFinite(event.timestamp) ? { timestamp: event.timestamp } : {}),
    type: undefined,
    platform: 'javascript',
    level: 'error',
    tags,
    ...(tags.route_category ? { transaction: tags.route_category } : {}),
    ...(tags.marketlift_release ? { release: tags.marketlift_release } : {}),
    exception: { values: [{
      type,
      value: tags.failure_kind || 'runtime',
      ...(frames.length ? { stacktrace: { frames } } : {}),
    }] },
  };
}

export function captureGlobalErrorReference(error: Error & { digest?: string }, capture: (() => unknown) | undefined): string | undefined {
  try {
    const id = safeErrorEventId(capture?.());
    if (id) return id;
  } catch { /* A telemetry failure must not break recovery. */ }
  return safeErrorDigest(error.digest);
}

/** A rejected module import is cached by the current document. Retrying its
 * React render cannot fetch a healthy replacement. Reload only on an explicit
 * user action and only for the recognized chunk failures; never auto-reload. */
export function retryGlobalError(error: Error, reset: () => void, reload: () => void) {
  if (classifyGlobalError(error) === 'chunk_load') reload();
  else reset();
}
