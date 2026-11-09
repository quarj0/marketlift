import { expect, test } from '@playwright/test';
import { webPushErrorMessage } from '../src/lib/web-push-errors';

test('missing server configuration is distinguished from denied permission', () => {
  expect(webPushErrorMessage(new Error('Web Push is not configured on the Marketlift API.'), 'en')).toContain('not configured on the server');
  expect(webPushErrorMessage(new DOMException('blocked', 'NotAllowedError'), 'en')).toContain('blocked in this browser');
});

test('browser push service failures explain connection and VPN checks', () => {
  expect(webPushErrorMessage(new DOMException('Registration failed - push service error', 'AbortError'), 'en')).toContain('VPN or firewall');
  expect(webPushErrorMessage(new DOMException('failed', 'NetworkError'), 'pt-BR')).toContain('VPN');
});

test('unknown registration errors never expose subscription secrets', () => {
  const text = webPushErrorMessage(new Error('private endpoint with secret auth key'), 'en');
  expect(text).toContain('registration was not confirmed');
  expect(text).not.toContain('secret auth key');
});
