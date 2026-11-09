/**
 * User-facing errors for REST and GraphQL.
 * DRF may respond with arrays, strings, detail, or field-level objects.
 * Never reveal server tracebacks or internal diagnostics in a 5xx response.
 */

const FALLBACK: Record<number, string> = {
  400: "We couldn't complete that request. Check your information and try again.",
  401: "Your session has expired. Sign in to continue.",
  403: "You don't have permission to perform this action.",
  404: "The requested item is no longer available.",
  408: "The request timed out. Please try again.",
  409: "This information has changed. Refresh the page and try again.",
  413: "This file is too large. Choose a smaller file and try again.",
  422: "Some information needs to be corrected. Check the form and try again.",
  429: "Too many requests. Wait a moment and try again.",
  500: "Something went wrong on our server. Please try again shortly.",
  502: "The service is temporarily unavailable. Please try again shortly.",
  503: "The service is temporarily unavailable. Please try again shortly.",
  504: "The server took too long to respond. Please try again shortly.",
};

const FALLBACK_PT: Record<number, string> = {
  400: "Não foi possível concluir a solicitação. Verifique os dados e tente novamente.",
  401: "Sua sessão expirou. Entre novamente para continuar.",
  403: "Você não tem permissão para realizar esta ação.",
  404: "O item solicitado não está mais disponível.",
  408: "A solicitação demorou demais. Tente novamente.",
  409: "Essas informações foram alteradas. Atualize a página e tente novamente.",
  413: "Este arquivo é muito grande. Escolha um arquivo menor.",
  422: "Alguns dados precisam ser corrigidos. Verifique o formulário.",
  429: "Muitas solicitações. Aguarde um momento e tente novamente.",
  500: "Ocorreu um problema no servidor. Tente novamente em instantes.",
  502: "O serviço está temporariamente indisponível. Tente novamente em instantes.",
  503: "O serviço está temporariamente indisponível. Tente novamente em instantes.",
  504: "O servidor demorou demais para responder. Tente novamente em instantes.",
};

export function statusErrorMessage(status: number, locale?: string): string {
  const fallback = locale === "pt-BR" ? FALLBACK_PT : FALLBACK;
  if (status >= 500) return fallback[status] || fallback[500];
  return fallback[status] || fallback[400];
}

function isInternalDiagnostic(message: string): boolean {
  // GraphQL schema mismatches and browser DOM runtime errors are for logs,
  // not for customer-facing notifications.
  return /(?:Cannot query field|Unknown type|Did you mean ['"]|GraphQL (?:request|validation|syntax)|Cannot return null for non-nullable field|Expected value of type|Failed to execute ['"]?(?:insertBefore|removeChild|replaceChild)|NotFoundError|ChunkLoadError|Hydration failed|Minified React error|TypeError:|ReferenceError:|SyntaxError:)/i.test(message);
}

function safeText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 500 || /<\s*(html|head|body|script)\b/i.test(trimmed)) return null;
  if (/traceback|stack trace|django\.core|internal server error|sqlstate|databaseerror|exception at \/|\/home\/|\/usr\/|sk_(?:test|live)_|whsec_|postgres(?:ql)?:\/\//i.test(trimmed)) return null;
  if (/^request failed with status \d+\.?$/i.test(trimmed)) return null;
  if (isInternalDiagnostic(trimmed)) return null;
  return trimmed;
}

function summarize(value: unknown, depth: number, field?: string): string | null {
  if (depth > 4 || value == null) return null;
  const direct = safeText(value);
  if (direct) return field ? `${field}: ${direct}` : direct;
  if (Array.isArray(value)) {
    const messages = value
      .slice(0, 3)
      .map((item) => summarize(item, depth + 1, field))
      .filter((item): item is string => Boolean(item));
    return messages.length ? [...new Set(messages)].join(" ") : null;
  }
  if (typeof value !== "object") return null;
  const object = value as Record<string, unknown>;
  for (const key of ["detail", "message", "error", "non_field_errors", "errors"]) {
    if (!(key in object)) continue;
    const candidate = summarize(object[key], depth + 1);
    if (candidate) return candidate;
  }
  const messages = Object.entries(object)
    .filter(([key]) => !["code", "status", "request_id", "trace_id", "details"].includes(key))
    .slice(0, 3)
    .map(([key, item]) => summarize(item, depth + 1, key.replace(/_/g, " ")))
    .filter((item): item is string => Boolean(item));
  return messages.length ? messages.join(" ") : null;
}

/** Use server validation/permission messages for expected 4xx, not 5xx. */
export function apiResponseErrorMessage(body: unknown, status: number, locale?: string): string {
  if (status >= 500) return statusErrorMessage(status, locale);
  return summarize(body, 0) || statusErrorMessage(status, locale);
}

export function requestFailureMessage(error: unknown, locale?: string): string {
  const portuguese = locale === "pt-BR";
  if (error instanceof Error) {
    if (error.name === "TimeoutError" || /timeout|timed out/i.test(error.message)) {
      return portuguese
        ? "A conexão demorou demais. Verifique sua internet e tente novamente."
        : "The connection timed out. Check your internet and try again.";
    }
    if (error.name === "AbortError") {
      return portuguese ? "A solicitação foi cancelada." : "The request was cancelled.";
    }
  }
  return portuguese
    ? "Não foi possível conectar ao servidor. Verifique sua internet e tente novamente."
    : "Couldn't connect to the server. Check your internet connection and try again.";
}

/** Convert an unknown thrown value into safe, actionable UI text. */
export function userFacingError(error: unknown, locale?: string, fallback?: string): string {
  const portuguese = locale === "pt-BR";
  if (error instanceof Error) {
    const status = "status" in error && typeof error.status === "number" ? error.status : undefined;
    if (status && status >= 500) return statusErrorMessage(status, locale);
    const code = "code" in error && typeof error.code === "string" ? error.code : "";
    if (code === "NETWORK_ERROR" || code === "TIMEOUT_ERROR") {
      return requestFailureMessage(code === "TIMEOUT_ERROR"
        ? new DOMException("Timeout", "TimeoutError")
        : new TypeError("Network error"), locale);
    }
    if (error.name === "TimeoutError" || error.name === "AbortError" || error instanceof TypeError) {
      return requestFailureMessage(error, locale);
    }
    if (error.message.toLowerCase().includes("vacation mode")) {
      return portuguese
        ? "Este vendedor está em modo de férias e não aceita novas mensagens ou ofertas no momento."
        : "This seller is in vacation mode and isn't accepting new messages or offers right now.";
    }
    const message = safeText(error.message);
    if (message) return message;
    if (status) return statusErrorMessage(status, locale);
  }
  return fallback || (portuguese
    ? "Não foi possível concluir a ação. Tente novamente."
    : "We couldn't complete that action. Please try again.");
}
