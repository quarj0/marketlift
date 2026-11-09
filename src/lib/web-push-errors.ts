/** Explain registration failures without exposing endpoints, keys or server details. */
export function webPushErrorMessage(error: unknown, locale: string): string {
  const pt = locale === 'pt-BR';
  const name = error instanceof Error ? error.name : '';
  const message = error instanceof Error ? error.message.toLowerCase() : '';
  if (message.includes('not configured') || message.includes('vapid')) return pt
    ? 'As notificações deste dispositivo ainda não estão configuradas no servidor. Suas preferências foram mantidas.'
    : 'Device notifications are not configured on the server yet. Your preferences have been kept.';
  if (name === 'NotAllowedError' || message.includes('permission')) return pt
    ? 'As notificações estão bloqueadas neste navegador. Permita notificações nas configurações deste site e tente novamente.'
    : 'Notifications are blocked in this browser. Allow notifications in this site’s settings and try again.';
  if (name === 'NotSupportedError' || message.includes('does not support')) return pt
    ? 'Este navegador não oferece suporte a notificações push. Use um navegador compatível; no iPhone, instale o site pela tela inicial do Safari.'
    : 'This browser does not support push notifications. Use a supported browser; on iPhone, install the site from Safari to your Home Screen.';
  if (message.includes('service worker')) return pt
    ? 'O serviço de notificações do site não ficou pronto. Recarregue a página e tente novamente.'
    : 'The site’s notification worker did not become ready. Reload the page and try again.';
  if (name === 'AbortError' || name === 'NetworkError' || message.includes('push service')) return pt
    ? 'O navegador não conseguiu acessar o serviço de notificações. Verifique sua conexão e se a VPN ou o firewall permite notificações push, e tente novamente.'
    : 'The browser could not reach its push service. Check your connection and whether your VPN or firewall allows push notifications, then try again.';
  return pt
    ? 'O registro deste dispositivo não foi confirmado. Suas preferências foram mantidas; tente novamente ou entre na conta novamente.'
    : 'Device registration was not confirmed. Your preferences have been kept; try again or sign in again.';
}
