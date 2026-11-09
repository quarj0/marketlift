import type { ErrorEvent } from "@sentry/nextjs";

export function cleanUrl(value: string): string {
  const clean = value.split(/[?#]/, 1)[0];
  return clean.replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/@]+@/i, "$1");
}

function redact(value: string): string {
  return value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/Bearer\s+[^\s,;]+/gi, "Bearer [redacted]")
    .replace(/((?:password|token|secret|authorization|api[_-]?key)=)[^\s&]+/gi, "$1[redacted]")
    .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, "[cpf]");
}

/** Keep stack traces and browser versions, never request payloads or identities. */
export function scrubSentryEvent(event: ErrorEvent): ErrorEvent {
  delete event.user;
  delete event.extra;
  delete event.breadcrumbs;
  if (event.request) {
    event.request = { method: event.request.method, url: event.request.url ? cleanUrl(event.request.url) : undefined };
  }
  if (event.message) event.message = redact(event.message);
  if (event.contexts) {
    const contexts: NonNullable<ErrorEvent["contexts"]> = {};
    for (const key of ["browser", "os", "runtime"]) {
      const context = event.contexts[key];
      if (context) contexts[key] = { name: context.name, version: context.version };
    }
    event.contexts = contexts;
  }
  for (const exception of event.exception?.values ?? []) {
    if (exception.value) exception.value = redact(exception.value);
    if (exception.mechanism) delete exception.mechanism.data;
    for (const frame of exception.stacktrace?.frames ?? []) {
      delete frame.vars;
      if (frame.filename) frame.filename = cleanUrl(frame.filename);
      if (frame.abs_path) frame.abs_path = cleanUrl(frame.abs_path);
    }
  }
  return event;
}

export const sentryDataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
  frameContextLines: 0,
};
