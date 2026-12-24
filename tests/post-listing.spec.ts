import { test, expect, type Page } from '@playwright/test';
import { mockApi, respond, listing } from './fixtures';

// These tests rely on Playwright routing, not service-worker network handling.
test.use({ serviceWorkers: 'block' });

if (process.env.MARKETLIFT_POSTING_MOBILE === '1') {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
}

async function setupPosting(page: Page, goods = false) {
  await mockApi(page, true);
  page.on('pageerror', error => console.error('Posting page error:', error.message));
  page.on('requestfailed', request => console.error('Posting request failed:', new URL(request.url()).pathname, request.failure()?.errorText));
  const category = { id: goods ? 'other' : 'services', name: goods ? 'Other' : 'Services', active: true, schemaVersion: 1, description: '', pricing: { mode: 'optional', label: 'Price' }, condition: { enabled: false, required: false, options: [] }, fields: [], subcategories: [] };
  const submissions: Record<string, unknown>[] = [];
  await page.route('http://127.0.0.1:8123/**/locations/search/**', route => respond(route, { results: [{ countryCode: 'BR', stateCode: 'SP', state: 'São Paulo', city: 'São Paulo', district: 'Centro', latitude: -23.55, longitude: -46.63, locationToken: 'test-signed-location' }] }));
  await page.route('http://127.0.0.1:8123/graphql/**', async route => {
    if (route.request().method() === 'OPTIONS') return respond(route, {});
    const body = route.request().postDataJSON();
    if (body.query.includes('CreateAndPublishListing')) {
      submissions.push(body.variables.input);
      return respond(route, { data: { createAndPublishListing: { ...listing('posting-test', 'São Paulo'), status: 'published', description: body.variables.input.description, category: 'services', images: [] } } });
    }
    if (body.query.includes('query Category(')) return respond(route, { data: { category } });
    if (body.query.includes('query Categories')) return respond(route, { data: { categories: [category] } });
    if (body.query.includes('query MyListings')) return respond(route, { data: { myListings: [] } });
    return route.fallback();
  });
  return submissions;
}

test('listing steps show Zod 4 field errors without throwing or validating future steps', async ({ page }) => {
  await setupPosting(page);
  const uncaughtValidation: string[] = [];
  page.on('pageerror', error => {
    if (/ZodError/.test(error.message)) uncaughtValidation.push(error.message);
  });

  await page.goto('/selling/listings/new');
  await expect(page.getByText(/O rascunho é salvo nesta aba|Drafts are saved in this tab/)).toBeVisible();
  await page.locator('input[name="title"]').fill('TEST two-step validation check');
  await page.getByRole('button', { name: /Selecione a categoria|Choose a category/ }).click();
  await page.locator('#marketlift-category-options').getByRole('button', { name: /Serviços|Services/ }).click();
  await page.getByRole('button', { name: /Selecionar localização|Select location/ }).click();
  const location = page.locator('#marketlift-post-location-fields');
  await location.getByLabel(/Estado|State/, { exact: true }).selectOption('SP');
  await location.getByLabel(/Cidade|City/, { exact: true }).fill('São Paulo');
  await location.getByLabel(/Bairro|District|Neighborhood/, { exact: true }).fill('Centro');

  const next = page.getByRole('button', { name: /Continuar|Continue/, exact: true });
  await expect(next).toBeEnabled();
  await next.click();
  const description = page.locator('textarea[name="description"]');
  await expect(description).toBeVisible();
  expect(uncaughtValidation).toEqual([]);

  // Description belongs to the details stage, not the initial item/location stage.
  await next.click();
  await expect(description.locator('xpath=..').locator('span.text-red-600')).toBeVisible();
  expect(uncaughtValidation).toEqual([]);

  await description.fill('TEST ONLY: listing description is long enough to proceed to review.');
  await next.click();
  await expect(page.getByText('TEST two-step validation check', { exact: true })).toBeVisible();
  expect(uncaughtValidation).toEqual([]);
});

test('seller can complete and submit a service listing from the posting form', async ({ page }) => {
  const submissions = await setupPosting(page);
  await page.goto('/selling/listings/new');
  await expect(page.getByText(/O rascunho é salvo nesta aba|Drafts are saved in this tab/)).toBeVisible();
  await page.locator('input[name="title"]').fill('TEST listing posting check');
  await page.getByRole('button', { name: /Selecione a categoria|Choose a category/ }).click();
  await page.locator('#marketlift-category-options').getByRole('button', { name: /Serviços|Services/ }).click();
  await page.getByRole('button', { name: /Selecionar localização|Select location/ }).click();
  const location = page.locator('#marketlift-post-location-fields');
  await location.getByLabel(/Estado|State/, { exact: true }).selectOption('SP');
  await location.getByLabel(/Cidade|City/, { exact: true }).fill('São Paulo');
  await location.getByLabel(/Bairro|District|Neighborhood/, { exact: true }).fill('Centro');
  await page.getByRole('button', { name: /Continuar|Continue/, exact: true }).click();
  await page.locator('textarea[name="description"]').fill('TEST ONLY: checking that a seller can submit a complete listing through the posting form.');
  await page.getByRole('button', { name: /Continuar|Continue/, exact: true }).click();
  await page.getByRole('button', { name: /Publicar anúncio|Publish listing|Post ad/ }).click();
  await expect.poll(() => submissions.length).toBe(1);
  await expect(page.getByRole('heading', { name: /publicado|published/i })).toBeVisible();
  expect(submissions[0]).toMatchObject({ categoryId: 'services', title: 'TEST listing posting check', city: 'São Paulo', stateCode: 'SP', district: 'Centro', imageUploadIds: [] });
});


for (const directStorageBlocked of [false, true]) {
  test(`seller can publish a product with three photos${directStorageBlocked ? ' when direct storage is unreachable' : ' after a deployment update'}`, async ({ page, browserName }) => {
    const submissions = await setupPosting(page, true);
    let serveNewVersion = false;
    await page.route('**/app-version', async route => {
      if (!serveNewVersion) return route.continue();
      await route.fulfill({ contentType: 'text/plain', body: '11111111-1111-4111-8111-111111111111' });
    });
    let prepared = 0;
    let proxied = 0;
    await page.route('https://storage.example.invalid/**', route => route.abort('failed'));
    await page.route('http://127.0.0.1:8123/api/v1/uploads/**', async route => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': 'http://127.0.0.1:3101', 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS', 'Access-Control-Allow-Headers': 'content-type,x-csrftoken' } });
      if (route.request().url().endsWith('/prepare/')) {
        const id = `posting-photo-${++prepared}`;
        return respond(route, { upload: { id }, target: { method: 'PUT', url: directStorageBlocked ? `https://storage.example.invalid/${id}` : `/api/v1/uploads/${id}/content/` }, fallbackUrl: `/api/v1/uploads/${id}/content/` });
      }
      if (route.request().method() === 'PUT') {
        proxied++;
        expect(route.request().headers()['x-csrftoken']).toBe('test');
        const body = route.request().postDataBuffer();
        // WebKit interception may omit binary request bodies from inspector metadata.
        if (browserName !== 'webkit' || body !== null) {
          expect(body?.length ?? 0).toBeGreaterThan(0);
        } else {
          expect(route.request().headers()['content-type']).toMatch(/^image\//);
        }
      }
      return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': 'http://127.0.0.1:3101', 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS', 'Access-Control-Allow-Headers': 'content-type,x-csrftoken' } });
    });
    await page.goto('/selling/listings/new');
  await expect(page.getByText(/O rascunho é salvo nesta aba|Drafts are saved in this tab/)).toBeVisible();
    await page.locator('input[name="title"]').fill('TEST product posting check');
    await page.getByRole('button', { name: /Selecione a categoria|Choose a category/ }).click();
    await page.locator('#marketlift-category-options').getByRole('button', { name: /Outros|Other/ }).click();
    await page.getByRole('button', { name: /Selecionar localização|Select location/ }).click();
    const location = page.locator('#marketlift-post-location-fields');
    await location.getByLabel(/Estado|State/, { exact: true }).selectOption('SP');
    await location.getByLabel(/Cidade|City/, { exact: true }).fill('São Paulo');
    await location.getByLabel(/Bairro|District|Neighborhood/, { exact: true }).fill('Centro');
    // Exercise the mobile-browser fallback when createImageBitmap is unavailable.
    if (directStorageBlocked) await page.evaluate(() => {
      Object.defineProperty(window, 'createImageBitmap', { configurable: true, value: undefined });
    });
    const photos = await page.evaluate(() => [1, 2, 3].map(seed => {
      const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 480;
      const ctx = canvas.getContext('2d')!;
      let random = seed * 9013;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 9; x++) {
        random = (random * 1664525 + 1013904223) >>> 0;
        const level = random % 256; ctx.fillStyle = `rgb(${level},${level},${level})`; ctx.fillRect(x * 72, y * 60, 72, 60);
      }
      return canvas.toDataURL('image/png').split(',')[1];
    }));
    await page.locator('input[type=file][accept*="image/png"]').setInputFiles(photos.map((base64, index) => ({ name: `test-item-view-${index}.png`, mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') })));
    const next = page.getByRole('button', { name: /Continuar|Continue/, exact: true });
    await expect(next).toBeEnabled();
    if (directStorageBlocked) {
      await expect.poll(() => page.evaluate(() => Object.keys(sessionStorage).some(key =>
        key.startsWith('marketlift-listing-draft:v1:') && Boolean(JSON.parse(sessionStorage.getItem(key) || '{}').recoveryKey)
      ))).toBe(true);
      page.once('dialog', dialog => dialog.accept());
      await page.reload();
      await expect(page.getByRole('status').filter({ hasText: /Rascunho e mídia restaurados|Draft and media restored/ })).toBeVisible();
      await page.getByRole('button', { name: /Centro/ }).click();
      await location.getByLabel(/Bairro|District|Neighborhood/, { exact: true }).fill('Centro');
    }
    await next.click();
    await page.locator('textarea[name="description"]').fill('TEST ONLY: checking a product listing with three photos through the upload and publish flow.');
    await page.locator('input[name="price"]').fill('50');
    if (!directStorageBlocked) {
      serveNewVersion = true;
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      const update = page.getByRole('button', { name: /Atualizar agora|Update now/ });
      await expect(update).toBeEnabled();
      // Storage failure must leave the draft in the current document.
      await page.evaluate(() => {
        const open = indexedDB.open;
        indexedDB.open = () => { throw new DOMException('Storage disabled', 'SecurityError'); };
        window.addEventListener('restore-test-storage', () => { indexedDB.open = open; }, { once: true });
      });
      await update.click();
      await expect(page.getByRole('alert').filter({ hasText: /Não foi possível salvar o rascunho|could not save the draft/ })).toBeVisible();
      await expect(page.locator('input[name="price"]')).toHaveValue('50');
      await page.evaluate(() => window.dispatchEvent(new Event('restore-test-storage')));

      serveNewVersion = false;
      await Promise.all([page.waitForEvent('load'), update.click()]);
      await expect(page.getByRole('status').filter({ hasText: /Rascunho e mídia restaurados|Draft and media restored/ })).toBeVisible();
      await expect(page.locator('input[name="title"]')).toHaveValue('TEST product posting check');
      // A later reload should still restore the same checkpoint after autosave.
      page.once('dialog', dialog => dialog.accept());
      await page.reload();
      await expect(page.getByRole('status').filter({ hasText: /Rascunho e mídia restaurados|Draft and media restored/ })).toBeVisible();
      await page.getByRole('button', { name: /Centro/ }).click();
      await location.getByLabel(/Bairro|District|Neighborhood/, { exact: true }).fill('Centro');
      await next.click();
      await expect(page.locator('textarea[name="description"]')).toHaveValue(/checking a product listing/);
      await expect(page.locator('input[name="price"]')).toHaveValue('50');
    }
    await page.getByRole('button', { name: /Continuar|Continue/, exact: true }).click();
    await page.getByRole('button', { name: /Publicar anúncio|Publish listing|Post ad/ }).click();
    await expect.poll(() => submissions.length).toBe(1);
    await expect(page.getByRole('heading', { name: /publicado|published/i })).toBeVisible();
    expect(submissions[0].imageUploadIds).toHaveLength(3);
    expect(proxied).toBe(3);
  });
}

async function publishServiceListing(page: Page, title: string) {
  await expect(page.getByText(/O rascunho é salvo nesta aba|Drafts are saved in this tab/)).toBeVisible();
  await page.locator('input[name="title"]').fill(title);
  await page.getByRole('button', { name: /Selecione a categoria|Choose a category/ }).click();
  await page.locator('#marketlift-category-options').getByRole('button', { name: /Serviços|Services/ }).click();
  await page.getByRole('button', { name: /Selecionar localização|Select location/ }).click();
  const location = page.locator('#marketlift-post-location-fields');
  await location.getByLabel(/Estado|State/, { exact: true }).selectOption('SP');
  await location.getByLabel(/Cidade|City/, { exact: true }).fill('São Paulo');
  await location.getByLabel(/Bairro|District|Neighborhood/, { exact: true }).fill('Centro');
  const next = page.getByRole('button', { name: /Continuar|Continue/, exact: true });
  await next.click();
  await page.locator('textarea[name="description"]').fill('TEST ONLY: repeated posting through the same authenticated browser.');
  await next.click();
  await page.getByRole('button', { name: /Publicar anúncio|Publish listing|Post ad/ }).click();
  await expect(page.getByRole('heading', { name: /publicado|published/i })).toBeVisible();
}

test('reopens a fresh listing form through My listings after a successful publish', async ({ page }) => {
  const submissions = await setupPosting(page);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/selling/listings/new');
  await publishServiceListing(page, 'TEST first listing');
  await expect.poll(() => submissions.length).toBe(1);

  await page.locator('main').getByRole('link', { name: /Meus anúncios|My listings/i }).click();
  await expect(page).toHaveURL(/selling\/listings$/);
  await page.locator('main').getByRole('link', { name: /Adicionar anúncio|Add listing/i }).first().click();
  await expect(page).toHaveURL(/selling\/listings\/new$/);
  await expect(page.locator('input[name="title"]')).toHaveValue('');
  await publishServiceListing(page, 'TEST second listing');
  expect(submissions.map(item => item.title)).toEqual(['TEST first listing', 'TEST second listing']);
  expect(errors).toEqual([]);
});

test('browser history after publish preserves an unrelated new unpublished draft', async ({ page }) => {
  const submissions = await setupPosting(page);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/selling/listings/new');
  await publishServiceListing(page, 'TEST completed listing');
  await page.locator('main').getByRole('link', { name: /Meus anúncios|My listings/i }).click();
  await expect(page).toHaveURL(/selling\/listings$/);
  await page.goBack();
  await expect(page).toHaveURL(/selling\/listings\/new$/);
  await expect(page.locator('input[name="title"]')).toHaveValue('');

  const title = 'TEST retained unpublished draft';
  await page.locator('input[name="title"]').fill(title);
  await expect.poll(() => page.evaluate((value) => Object.keys(sessionStorage).some(key =>
    key.startsWith('marketlift-listing-draft:v1:') &&
    JSON.parse(sessionStorage.getItem(key) || '{}').values?.title === value
  ), title)).toBe(true);
  await page.goForward();
  await expect(page).toHaveURL(/selling\/listings$/);
  await page.goBack();
  await expect(page).toHaveURL(/selling\/listings\/new$/);
  await expect(page.locator('input[name="title"]')).toHaveValue(title);
  expect(submissions).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('explicit retry reloads a missing route module and preserves an already saved second draft', async ({ page, browserName }) => {
  // The Vinext dev module URL is deterministic. A real production deployment
  // can leave an old document referencing a removed fingerprinted asset.
  test.skip(process.env.E2E_VINEXT !== '1' || browserName !== 'chromium', 'Controlled Vinext module fault in Chromium.');
  const submissions = await setupPosting(page);
  await page.goto('/selling/listings/new');
  await publishServiceListing(page, 'TEST first listing before missing route');
  await expect.poll(() => submissions.length).toBe(1);
  await page.getByRole('button', { name: /Publicar outro|Post another|Anunciar outro/i }).click();
  const title = 'TEST second draft retained through module reload';
  await page.locator('input[name="title"]').fill(title);
  await page.getByRole('button', { name: /Selecione a categoria|Choose a category/ }).click();
  await page.locator('#marketlift-category-options').getByRole('button', { name: /Serviços|Services/ }).click();
  const photo = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640; canvas.height = 480;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#376997'; context.fillRect(0, 0, 640, 480);
    context.fillStyle = '#cc813b'; context.fillRect(70, 70, 480, 340);
    return canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
  });
  await page.locator('input[type=file][accept*="image/png"]').setInputFiles({
    name: 'test-recovered-photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(photo, 'base64'),
  });
  let uploaded = 0;
  await page.route('http://127.0.0.1:8123/api/v1/uploads/**', async route => {
    if (route.request().method() === 'OPTIONS') return respond(route, {});
    if (route.request().url().endsWith('/prepare/')) return respond(route, {
      upload: { id: 'test-recovered-upload' },
      target: { method: 'PUT', url: '/api/v1/uploads/test-recovered-upload/content/' },
      fallbackUrl: '/api/v1/uploads/test-recovered-upload/content/',
    });
    if (route.request().method() === 'PUT') uploaded++;
    return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': 'http://127.0.0.1:3101', 'Access-Control-Allow-Credentials': 'true' } });
  });
  await expect.poll(() => page.evaluate((value) => Object.keys(sessionStorage).some(key =>
    key.startsWith('marketlift-listing-draft:v1:') &&
    JSON.parse(sessionStorage.getItem(key) || '{}').values?.title === value &&
    Boolean(JSON.parse(sessionStorage.getItem(key) || '{}').recoveryKey)
  ), title)).toBe(true);

  // The route module has not been imported in this document. Return a real
  // HTTP 404 after first successful publication, then make it available again.
  let block = true;
  let failedModules = 0;
  let documentRequests = 0;
  page.on('request', request => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documentRequests++;
  });
  await page.route('**/src/app/selling/listings/page.tsx*', async route => {
    if (!block) return route.continue();
    failedModules++;
    return route.fulfill({ status: 404, contentType: 'text/plain', body: 'Missing stale route module' });
  });

  const mobileMenu = page.locator('main button[aria-haspopup="dialog"]').first();
  if (await mobileMenu.isVisible()) await mobileMenu.click();
  await page.locator('a[href="/selling/listings"]:visible').last().click();
  await expect.poll(() => failedModules).toBeGreaterThan(0);
  await expect(page.getByRole('heading', { name: /This page couldn.t load/ })).toBeVisible();
  expect(submissions).toHaveLength(1);
  // No automatic navigation or retry: the user decides when to reload.
  await page.waitForTimeout(500);
  expect(documentRequests).toBe(0);

  // Vinext's dev-only error inspector overlays the production fallback.
  const dismiss = page.getByRole('button', { name: 'Dismiss', exact: true });
  if (await dismiss.isVisible()) await dismiss.click();
  block = false;
  await Promise.all([
    page.waitForEvent('load'),
    page.getByRole('button', { name: 'Try again', exact: true }).click(),
  ]);
  await expect(page).toHaveURL(/selling\/listings$/);
  await expect(page.getByRole('heading', { name: /This page couldn.t load/ })).toHaveCount(0);
  expect(documentRequests).toBe(1);
  await page.locator('main').getByRole('link', { name: /Adicionar anúncio|Add listing/i }).first().click();
  await expect(page.locator('input[name="title"]')).toHaveValue(title);
  await expect(page.getByRole('status').filter({ hasText: /Rascunho e mídia restaurados|Draft and media restored/ })).toBeVisible();
  await expect(page.getByRole('img', { name: /test-recovered-photo.jpg/ })).toBeVisible();
  // Category is already selected in the restored draft; complete the
  // remaining steps using the restored photo rather than reselecting it.
  await page.getByRole('button', { name: /Selecionar localização|Select location/ }).click();
  const location = page.locator('#marketlift-post-location-fields');
  await location.getByLabel(/Estado|State/, { exact: true }).selectOption('SP');
  await location.getByLabel(/Cidade|City/, { exact: true }).fill('São Paulo');
  await location.getByLabel(/Bairro|District|Neighborhood/, { exact: true }).fill('Centro');
  const next = page.getByRole('button', { name: /Continuar|Continue/, exact: true });
  await next.click();
  await page.locator('textarea[name="description"]').fill('TEST ONLY: restored draft after missing module and explicit document retry.');
  await next.click();
  await page.getByRole('button', { name: /Publicar anúncio|Publish listing|Post ad/ }).click();
  await expect(page.getByRole('heading', { name: /publicado|published/i })).toBeVisible();
  expect(submissions[1].imageUploadIds).toEqual(['test-recovered-upload']);
  expect(uploaded).toBe(1);
  expect(submissions.map(item => item.title)).toEqual(['TEST first listing before missing route', title]);
  expect(documentRequests).toBe(1);
});

// Chromium page translation normally replaces text nodes with nested font
// wrappers. This models the DOM operation only, without a translation service;
// it preserves the existing visible strings and honors explicit no-translate
// boundaries by default. No synthetic exception is thrown.
async function replaceTranslatedTextNodes(page: Page, selector: string, force = false) {
  return page.evaluate(({ selector, force }) => {
    const root = document.querySelector(selector);
    if (!root) return 0;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const targets: Text[] = [];
    while (walker.nextNode()) {
      const text = walker.currentNode as Text;
      const parent = text.parentElement;
      if (!text.data.trim() || !parent || !parent.getClientRects().length ||
          parent.closest('script,style,textarea,input,option,select,svg,font,[contenteditable="true"]')) continue;
      if (!force && parent.closest('[translate="no"],.notranslate')) continue;
      targets.push(text);
    }
    for (const text of targets) {
      const outer = document.createElement('font');
      const inner = document.createElement('font');
      outer.style.verticalAlign = inner.style.verticalAlign = 'inherit';
      inner.textContent = text.data;
      outer.appendChild(inner);
      text.parentNode?.replaceChild(outer, text);
    }
    return targets.length;
  }, { selector, force });
}

test('translated DOM does not crash the second listing when the progress step changes', async ({ page }, testInfo) => {
  const submissions = await setupPosting(page);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && /NotFoundError|removeChild|insertBefore|Failed to execute/i.test(message.text())) {
      errors.push(message.text());
    }
  });
  await page.addInitScript(() => localStorage.setItem('marketlift-locale', 'pt-BR'));
  await page.goto('/selling/listings/new');
  await publishServiceListing(page, 'TEST first listing before page translation');
  await expect.poll(() => submissions.length).toBe(1);

  // The success and seller navigation controls opt out of DOM rewriting, but
  // the site itself remains eligible for translation.
  await expect(page.locator('main')).toHaveAttribute('translate', 'no');
  expect(await replaceTranslatedTextNodes(page, 'main')).toBe(0);
  await page.locator('main').getByRole('link', { name: /Meus anúncios|My listings/i }).click();
  await expect(page).toHaveURL(/selling\/listings$/);
  await replaceTranslatedTextNodes(page, 'main');
  await page.locator('main').getByRole('link', { name: /Adicionar anúncio|Add listing/i }).first().click();
  await expect(page.locator('input[name="title"]')).toHaveValue('');

  // Native UI localization still works on the guarded wizard. Switch before
  // editing; the form and progress labels use app-localized accessible text.
  const mobile = process.env.MARKETLIFT_POSTING_MOBILE === '1' || testInfo.project.use.hasTouch;
  const languageControls = mobile ? page.locator('header nav') : page.locator('header');
  const portuguese = languageControls.getByRole('button', { name: 'Idioma: Português (Brasil)' });
  const portuguesePill = portuguese.getByText('PT', { exact: true });
  await expect(portuguese).toHaveAttribute('aria-haspopup', 'menu');
  const portugueseId = await portuguese.getAttribute('id');
  expect(portugueseId).toBeTruthy();
  await expect(portuguesePill).toBeVisible();
  if (mobile) await portuguesePill.tap();
  else {
    await portuguese.focus();
    await expect(portuguese).toBeFocused();
    await portuguese.press('Enter');
  }
  // Radix hides the rest of the document from the accessibility tree while
  // the menu is open, so inspect the same trigger's DOM attribute by its ID.
  await expect(page.locator(`[id=${JSON.stringify(portugueseId)}]`)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('menu', { name: 'Idioma: Português (Brasil)' })).toBeVisible();
  const englishOption = page.getByRole('menuitemradio', { name: /EN.*English/ });
  await expect(page.getByRole('menuitemradio', { name: /PT.*Português/ })).toHaveAttribute('aria-checked', 'true');
  await expect(englishOption).toHaveAttribute('aria-checked', 'false');
  if (mobile) await englishOption.tap();
  else {
    await englishOption.focus();
    await expect(englishOption).toBeFocused();
    await englishOption.press('Enter');
  }
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByText('Item and photos', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeVisible();
  const english = languageControls.getByRole('button', { name: 'Language: English' });
  const englishPill = english.getByText('EN', { exact: true });
  await expect(english).toHaveAttribute('aria-haspopup', 'menu');
  const englishId = await english.getAttribute('id');
  expect(englishId).toBeTruthy();
  await expect(englishPill).toBeVisible();
  if (mobile) await englishPill.tap();
  else {
    await english.focus();
    await expect(english).toBeFocused();
    await english.press('Enter');
  }
  await expect(page.locator(`[id=${JSON.stringify(englishId)}]`)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('menu', { name: 'Language: English' })).toBeVisible();
  const portugueseOption = page.getByRole('menuitemradio', { name: /PT.*Português/ });
  await expect(page.getByRole('menuitemradio', { name: /EN.*English/ })).toHaveAttribute('aria-checked', 'true');
  await expect(portugueseOption).toHaveAttribute('aria-checked', 'false');
  if (mobile) await portugueseOption.tap();
  else {
    await portugueseOption.focus();
    await expect(portugueseOption).toBeFocused();
    await portugueseOption.press('Enter');
  }
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
  await expect(page.getByText('Item e fotos', { exact: true })).toBeVisible();
  await expect(languageControls.getByRole('button', { name: 'Idioma: Português (Brasil)' })).toHaveAttribute('aria-expanded', 'false');

  const title = 'TEST second listing with DOM translation';
  await page.locator('input[name="title"]').fill(title);
  await page.getByRole('button', { name: /Selecione a categoria|Choose a category/ }).click();
  await page.locator('#marketlift-category-options').getByRole('button', { name: /Serviços|Services/ }).click();
  await page.getByRole('button', { name: /Selecionar localização|Select location/ }).click();
  const location = page.locator('#marketlift-post-location-fields');
  await location.getByLabel(/Estado|State/, { exact: true }).selectOption('SP');
  await location.getByLabel(/Cidade|City/, { exact: true }).fill('São Paulo');
  await location.getByLabel(/Bairro|District|Neighborhood/, { exact: true }).fill('Centro');
  const next = page.getByRole('button', { name: /Continuar|Continue/, exact: true });
  await expect(next).toBeEnabled();
  await expect(page.locator('main form')).toHaveAttribute('translate', 'no');
  expect(await replaceTranslatedTextNodes(page, 'main form')).toBe(0);

  const progress = 'main div:has(> [aria-current="step"])';
  expect(await replaceTranslatedTextNodes(page, progress)).toBe(0);
  // Deliberately ignore the guard for the precise formerly broken progress
  // nodes, to prove stable icon/label containers fix the reconciliation bug.
  expect(await replaceTranslatedTextNodes(page, progress, true)).toBeGreaterThan(0);
  await next.click();
  await expect(page.locator('textarea[name="description"]')).toBeVisible();
  await expect(page.locator('[aria-current="step"]')).toContainText('Detalhes e preço');
  await page.locator('textarea[name="description"]').fill('TEST ONLY: successful second listing with browser-translator-style text replacement.');
  // Stress the second transition too: the old label nodes are still mutated.
  await replaceTranslatedTextNodes(page, progress, true);
  expect(await page.locator(progress).locator('font').count()).toBeGreaterThan(0);
  await next.click();
  await expect(page.locator('[aria-current="step"]')).toContainText('Revisar');
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Publicar anúncio|Publish listing|Post ad/ }).click();
  await expect(page.getByRole('heading', { name: /publicado|published/i })).toBeVisible();
  expect(submissions.map(item => item.title)).toEqual(['TEST first listing before page translation', title]);
  await expect(page.getByRole('heading', { name: /This page couldn.t load/i })).toHaveCount(0);
  expect(errors).toEqual([]);
  // Do not opt the document or public user-generated content out of translation.
  await expect(page.locator('html')).not.toHaveAttribute('translate', 'no');
  await expect(page.locator('body')).not.toHaveAttribute('translate', 'no');
});
