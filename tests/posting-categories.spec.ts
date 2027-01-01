import { test, expect, type Page } from '@playwright/test';
import { mockApi, respond, listing } from './fixtures';

const flash = { id: 'flash-drives', name: 'Flash Drives', icon: 'HardDrive', active: true, minimumImages: 1, searchKeywords: ['pendrive', 'pen drive', 'usb stick'], subcategories: [] };
const phones = { id: 'phones', name: 'Phones', icon: 'Smartphone', active: true, minimumImages: 2, searchKeywords: ['celular'], subcategories: [] };
const cars = { id: 'cars', name: 'Cars', icon: 'Car', active: true, minimumImages: 3, searchKeywords: ['carro'], subcategories: [] };
const tree = [{ id: 'electronics', name: 'Electronics', minimumImages: 2, subcategories: [{ id: 'computers', name: 'Computers', subcategories: [{ id: 'computer-storage', name: 'Storage Devices', subcategories: [flash] }] }, phones] }, { id: 'vehicles', name: 'Vehicles', minimumImages: 3, subcategories: [cars] }];

async function setup(page: Page) {
  await mockApi(page, true);
  const submissions: Record<string, unknown>[] = [];
  await page.route('http://127.0.0.1:8123/**/locations/search/**', route => respond(route, { results: [{ countryCode: 'BR', stateCode: 'SP', state: 'São Paulo', city: 'São Paulo', district: 'Centro', latitude: -23.55, longitude: -46.63, locationToken: 'signed-location' }] }));
  await page.route('http://127.0.0.1:8123/graphql/**', async route => {
    if (route.request().method() === 'OPTIONS') return respond(route, {});
    const body = route.request().postDataJSON();
    if (body.query.includes('query Categories')) return respond(route, { data: { categories: tree } });
    if (body.query.includes('query Category(')) {
      const fields = body.variables.id === 'flash-drives' ? [
        { id: 'capacity_gb', label: 'Storage capacity', type: 'select', required: true, options: [{ value: '64', label: '64 GB' }] },
        { id: 'model', label: 'Model', type: 'text', required: false },
        { id: 'interface', label: 'Interface', type: 'select', required: false, options: [{ value: 'USB-C', label: 'USB-C' }] },
      ] : [];
      return respond(route, { data: { category: { ...(body.variables.id === 'flash-drives' ? flash : body.variables.id === 'phones' ? phones : cars), schemaVersion: 5, fields, condition: { enabled: false, required: false, options: [] }, pricing: { mode: 'required', label: 'Price' } } } });
    }
    if (body.query.includes('CreateAndPublishListing')) {
      submissions.push(body.variables.input);
      return respond(route, { data: { createAndPublishListing: { ...listing('flash-test', 'São Paulo'), category: 'flash-drives', status: 'published', images: [] } } });
    }
    return route.fallback();
  });
  let prepared = 0;
  await page.route('http://127.0.0.1:8123/api/v1/uploads/**', route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': 'http://127.0.0.1:3101', 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS', 'Access-Control-Allow-Headers': 'content-type,x-csrftoken' } });
    if (route.request().url().endsWith('/prepare/')) {
      const id = `photo-${++prepared}`;
      return respond(route, { upload: { id }, target: { method: 'PUT', url: `/api/v1/uploads/${id}/content/` } });
    }
    return respond(route, {});
  });
  return submissions;
}

async function locate(page: Page) {
  await page.getByRole('button', { name: /Selecionar localização|Select location/ }).click();
  const location = page.locator('#marketlift-post-location-fields');
  await location.getByLabel(/Estado|State/, { exact: true }).selectOption('SP');
  await location.getByLabel(/Cidade|City/, { exact: true }).fill('São Paulo');
  await location.getByLabel(/Bairro|District|Neighborhood/, { exact: true }).fill('Centro');
}

async function photo(page: Page, seed: number) {
  const encoded = await page.evaluate(seed => {
    const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 480;
    const context = canvas.getContext('2d')!;
    let random = seed * 9013;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 9; x++) {
      random = (random * 1664525 + 1013904223) >>> 0;
      const level = random % 256; context.fillStyle = `rgb(${level},${level},${level})`; context.fillRect(x * 72, y * 60, 72, 60);
    }
    return canvas.toDataURL('image/png').split(',')[1];
  }, seed);
  await page.locator('input[type=file][accept*="image/png"]').setInputFiles({ name: `item-view-${seed}.png`, mimeType: 'image/png', buffer: Buffer.from(encoded, 'base64') });
}

test('a pendrive title suggests its category and publishes with one photo through three steps', async ({ page }) => {
  const submissions = await setup(page);
  await page.goto('/selling/listings/new');
  await page.locator('input[name=title]').fill('Pendrive SanDisk 64 GB');
  await page.getByRole('button', { name: /Eletrônicos.*Pendrives|Electronics.*Flash Drives/ }).click();
  await locate(page);
  await photo(page, 1);
  await page.getByRole('button', { name: /Continuar|Continue/, exact: true }).click();
  await expect(page.locator('#category-field-capacity_gb')).toBeVisible();
  await expect(page.locator('#category-field-model')).toBeHidden();
  await expect(page.locator('#category-field-screen_size')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Publicar anúncio|Publish listing/ })).toHaveCount(0);
  await page.locator('textarea[name=description]').fill('Pendrive SanDisk de 64 GB em ótimo estado, disponível para retirada.');
  await page.locator('input[name=price]').fill('50');
  await page.getByRole('button', { name: /Continuar|Continue/, exact: true }).click();
  await expect(page.locator('#category-field-capacity_gb')).toHaveAttribute('aria-invalid', 'true');
  await page.locator('#category-field-capacity_gb').selectOption('64');
  await page.getByText(/Mais detalhes \(opcional\)|More details \(optional\)/, { exact: true }).click();
  await expect(page.locator('#category-field-model')).toBeVisible();
  await page.locator('#category-field-interface').selectOption('USB-C');
  await page.getByRole('button', { name: /Continuar|Continue/, exact: true }).click();
  await expect(page.getByText('Pendrive SanDisk 64 GB', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Publicar anúncio|Publish listing/ }).click();
  await expect.poll(() => submissions.length).toBe(1);
  expect(submissions[0]).toMatchObject({ categoryId: 'flash-drives', attributes: { capacity_gb: '64', interface: 'USB-C' } });
  expect(submissions[0].imageUploadIds).toHaveLength(1);
});

for (const [title, name, minimum] of [['Celular Samsung novo', /Eletrônicos.*Celulares|Electronics.*Phones/, 2], ['Carro familiar conservado', /Veículos.*Carros|Vehicles.*Cars/, 3]] as const) {
  test(`the item photo requirement is ${minimum} and one photo cannot bypass it`, async ({ page }) => {
    await setup(page);
    await page.goto('/selling/listings/new');
    await page.locator('input[name=title]').fill(title);
    await page.getByRole('button', { name }).click();
    await locate(page);
    const next = page.getByRole('button', { name: /Continuar|Continue/, exact: true });
    for (let i = 1; i <= minimum; i++) {
      await expect(next).toBeDisabled();
      await photo(page, i);
    }
    await expect(next).toBeEnabled();
  });
}

test('category search finds a Portuguese item alias through the hierarchy', async ({ page }) => {
  await setup(page);
  await page.goto('/selling/listings/new');
  await page.getByRole('button', { name: /Selecione a categoria|Choose a category/ }).click();
  await page.getByRole('searchbox', { name: /Buscar categoria|Search categories/ }).fill('pendrive');
  await page.locator('#marketlift-category-options').getByRole('button', { name: /Pendrives|Flash Drives/ }).click();
  await expect(page.getByRole('button', { name: /Eletrônicos.*Pendrives|Electronics.*Flash Drives/ })).toBeVisible();
});
