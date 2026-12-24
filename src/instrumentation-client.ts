import * as Sentry from "@sentry/nextjs";
import { scrubSentryEvent, sentryDataCollection } from "./lib/sentry-privacy";

import { scrubGlobalErrorEvent } from "./lib/global-error-diagnostics";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || process.env.NODE_ENV,
    release: process.env.NEXT_PUBLIC_SENTRY_RELEASE,
    dataCollection: sentryDataCollection,
    tracesSampleRate: 0,
    beforeSendLog: () => null,
    beforeSendMetric: () => null,
    sendClientReports: false,
    tracePropagationTargets: [],
    integrations: (defaults) => defaults.filter((integration) =>
      !["BrowserSession", "Breadcrumbs", "ContextLines", "BrowserTracing", "Replay", "ReplayCanvas", "BrowserProfiling", "Console"].includes(integration.name)),
    beforeBreadcrumb: () => null,
    beforeSend: (event) => event.tags?.diagnostic_kind === "global_error"
      ? scrubGlobalErrorEvent(event, window.location.origin)
      : scrubSentryEvent(event),
    initialScope: { tags: { service: "marketplace" } },
  });
}
