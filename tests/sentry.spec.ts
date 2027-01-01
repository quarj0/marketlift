import { test, expect } from '@playwright/test';
import { mockApi } from './fixtures';

test('browser errors reach the Sentry transport without URL parameters or private text', async ({ page }) => {
  test.skip(process.env.MARKETLIFT_TEST_SENTRY !== '1', 'Requires build with local-only NEXT_PUBLIC_SENTRY_DSN=http://public@127.0.0.1:8123/1');
  await mockApi(page);
  const events: Record<string, unknown>[] = [];
  await page.route('http://127.0.0.1:8123/api/1/envelope/**', async route => {
    if (route.request().method() === 'POST') {
      const lines = (route.request().postData() || '').split('\n');
      for (let i = 1; i < lines.length - 1; i += 2) {
        if (JSON.parse(lines[i]).type === 'event') events.push(JSON.parse(lines[i + 1]));
      }
    }
    await route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'http://127.0.0.1:3101','Access-Control-Allow-Credentials':'true','Access-Control-Allow-Headers':'*'},body:'{}'});
  });
  await page.goto('/about?token=private-value&email=seller%40example.invalid');
  await expect(page.locator('h1')).toBeVisible();
  await page.evaluate(() => {
    const error = new Error('Sentry browser smoke seller@example.invalid token=private-value');
    window.dispatchEvent(new ErrorEvent('error', {error,message:error.message}));
  });
  await expect.poll(() => events.length).toBe(1);
  const report = JSON.stringify(events);
  expect(report).toContain('Sentry browser smoke');
  expect(report).not.toContain('private-value');
  expect(report).not.toContain('seller@example.invalid');
  expect(events[0].user).toBeUndefined();
  expect(events[0].breadcrumbs).toBeUndefined();
});
