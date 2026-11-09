import { expect, test, type Page } from "@playwright/test";
import { listing, mockApi, respond, user } from "./fixtures";

async function setup(page: Page, owner = true) {
  await mockApi(page, true);
  const field = (id: string, label: string, type = "text", required = false) => ({ id, label, type, required, options: [], filterable: false });
  const base = { active: true, subcategories: [], schemaVersion: 1, fields: [], pricing: { mode: "required", label: "Price" }, condition: { enabled: false, options: [] }, minimumImages: 0 };
  const other = { ...base, id: "other", name: "Other", fields: [field("item_type", "Item type")] };
  const flash = { ...base, id: "flash-drives", name: "Flash Drives", fields: [field("capacity", "Capacity (GB)", "number", true)] };
  const categories = [{ ...base, id: "electronics", name: "Electronics", subcategories: [flash] }, other];
  const seller = { id: "seller", name: "Seller", verified: false, sellerType: "individual", rating: 0, reviews: 0, phone: "+5511912345678", location: { countryCode: "BR", city: "São Paulo", stateCode: "SP", state: "São Paulo" } };
  const state = { item: { ...listing("drive", "São Paulo"), seller, location: { ...listing("drive", "São Paulo").location, district: "Centro" }, title: "Flash drive", description: "A reliable flash drive with plenty of storage for daily use.", category: "other", status: "published", negotiable: true, attributes: { item_type: "USB Drive" } as Record<string, unknown> }, updates: [] as Record<string, unknown>[] };
  await page.route("http://127.0.0.1:8123/api/v1/auth/session/", route => respond(route, { authenticated: true, user: { ...user, countryCode: "BR", sellerProfile: { ...user.sellerProfile, sellerId: owner ? "seller" : "buyer" } } }));
  await page.route("http://127.0.0.1:8123/graphql/**", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    const { query, variables } = route.request().postDataJSON();
    if (query.includes("mutation UpdateListing")) {
      state.updates.push(variables.input);
      state.item = { ...state.item, category: variables.input.categoryId, attributes: variables.input.attributes };
      return respond(route, { data: { updateListing: state.item } });
    }
    if (query.includes("query MyListings")) return respond(route, { data: { myListings: [state.item] } });
    if (query.includes("query Category(")) return respond(route, { data: { category: variables.id === "flash-drives" ? flash : other } });
    if (query.includes("query Seller(")) return respond(route, { data: { seller } });
    if (query.includes("query Listing(")) return respond(route, { data: { listing: state.item } });
    return respond(route, { data: { categories, similarListings: [], sellerReviews: [], mySavedListingIds: [], unreadMessageCount: 0, unreadNotificationCount: 0 } });
  });
  return state;
}

test("published category correction requires confirmation and new details, without retaining old attributes", async ({ page }) => {
  const state = await setup(page);
  await page.goto("/selling/listings/drive/edit");
  await page.getByRole("button", { name: /^(Other|Outro|Outros)$/ }).click();
  await page.getByRole("button", { name: /^(Electronics|Eletrônicos)$/ }).click();
  await page.getByRole("button", { name: /Flash Drives|Pendrives/ }).click();
  const save = page.getByRole("button", { name: /Salvar alterações|Save changes/ });
  await expect(save).toBeDisabled();
  await page.getByRole("checkbox", { name: /corrigindo|correcting/ }).check();
  await page.getByLabel(/Capacity/).fill("32");
  await save.click();
  await expect.poll(() => state.updates.length).toBe(1);
  expect(state.updates[0].categoryId).toBe("flash-drives");
  expect(state.updates[0].attributes).toEqual({ capacity: 32 });
  await page.reload();
  await expect(page.getByRole("button", { name: /Flash Drives|Pendrives/ })).toBeVisible();
});

test("listing owners see editing instead of self-contact and self-offer controls on desktop and mobile", async ({ page }) => {
  await setup(page);
  await page.goto("/listing/samsung-drive");
  await expect(page.getByRole("link", { name: /Editar anúncio|Edit listing/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Enviar mensagem|Message seller|Mostrar contato|Show contact/ })).toHaveCount(0);
  await expect(page.getByText(/Fazer uma oferta|Make an offer/, { exact: true })).toHaveCount(0);
  await expect(page.getByText(/Item type|Tipo de item/, { exact: true })).toBeVisible();
  await expect(page.getByText("item_type", { exact: true })).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("button", { name: /Enviar mensagem|Message seller|Mostrar contato|Show contact/ })).toHaveCount(0);
});

test("buyers retain seller contact and offer controls", async ({ page }) => {
  await setup(page, false);
  await page.goto("/listing/samsung-drive");
  await expect(page.getByRole("button", { name: /Enviar mensagem|Message seller/ }).first()).toBeVisible();
  await expect(page.getByText(/Fazer uma oferta|Make an offer/, { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Editar anúncio|Edit listing/ })).toHaveCount(0);
});


test("buyers see only Buy now when online checkout is available", async ({ page }) => {
  await setup(page, false);
  await page.route("http://127.0.0.1:8123/graphql/**", (route) => {
    const body = route.request().postDataJSON() as { query: string };
    if (!body.query.includes("query ListingCommerce(")) return route.fallback();
    return respond(route, { data: { listingCommerce: {
      mode: "optional", checkoutEnabled: true, sellerCheckoutEnabled: true,
      inspectionAllowed: true, stockQuantity: 5, fulfillmentMethods: ["pickup"],
      reasons: [], requiresVerifiedSeller: true,
    } } });
  });
  await page.goto("/listing/samsung-drive");
  await expect(page.getByRole("link", { name: /Comprar agora|Buy now/ })).toBeVisible();
  await expect(page.getByText(/Optional checkout|Checkout opcional|Prefer to inspect first|Prefere ver o item primeiro/)).toHaveCount(0);
});

test("buyers see no purchase action when online checkout is unavailable", async ({ page }) => {
  await setup(page, false);
  await page.route("http://127.0.0.1:8123/graphql/**", (route) => {
    const body = route.request().postDataJSON() as { query: string };
    if (!body.query.includes("query ListingCommerce(")) return route.fallback();
    return respond(route, { data: { listingCommerce: {
      mode: "disabled", checkoutEnabled: false, sellerCheckoutEnabled: false,
      inspectionAllowed: true, stockQuantity: 0, fulfillmentMethods: [],
      reasons: ["category_classified_only"], requiresVerifiedSeller: true,
    } } });
  });
  await page.goto("/listing/samsung-drive");
  await expect(page.getByRole("link", { name: /Comprar agora|Buy now/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Enviar mensagem|Message seller/ }).first()).toBeVisible();
});

test("missing edit fields explain why saving is blocked", async ({ page }) => {
  const state = await setup(page);
  await page.goto("/selling/listings/drive/edit");
  await page.getByRole("textbox", { name: /Bairro|Neighborhood/ }).fill("");
  await page.getByRole("button", { name: /Salvar alterações|Save changes/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: /bairro|neighborhood/ })).toBeVisible();
  expect(state.updates).toHaveLength(0);
});

for (const width of [360, 412]) {
  test(`Chrome mobile editor stays readable and clear of navigation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 915 });
    await setup(page);
    await page.goto('/selling/listings/drive/edit');
    const title = page.getByRole('textbox', { name: /^(Título|Title)$/ });
    await expect(title).toBeVisible();
    await expect(page.locator('header')).toHaveCSS('position', 'relative');
    await expect(page.locator('header')).toHaveCSS('backdrop-filter', 'none');
    await expect(title).toHaveCSS('font-size', '16px');
    await expect(page.getByRole('combobox', { name: /^(Country|País)$/ })).toHaveCSS('font-size', '16px');
    await expect(page.locator('nav.fixed.bottom-0')).toHaveCount(0);
    await title.focus();
    await title.fill('Flash drive edited on Chrome');
    await page.screenshot({ path: test.info().outputPath('mobile-editor.png'), fullPage: true });
    await page.getByRole('button', { name: /Salvar alterações|Save changes/ }).scrollIntoViewIfNeeded();
    expect(await page.locator('header').evaluate(el => el.getBoundingClientRect().bottom)).toBeLessThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test('existing category remains named when the category tree is unavailable', async ({ page }) => {
  await setup(page);
  await page.route('http://127.0.0.1:8123/graphql/**', async route => {
    const query = route.request().postDataJSON()?.query || '';
    if (query.includes('query Categories {')) return respond(route, { data: { categories: [] } });
    return route.fallback();
  });
  await page.goto('/selling/listings/drive/edit');
  await expect(page.getByRole('button', { name: /^(Other|Outro|Outros)$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Choose a category|Selecione a categoria/ })).toHaveCount(0);
});

test('save button tolerates translation replacing its text node', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const state = await setup(page);
  await page.goto('/selling/listings/drive/edit');
  const save = page.getByRole('button', { name: /Salvar alterações|Save changes/ });
  await expect(save).toBeEnabled();
  await save.evaluate(button => {
    const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) if (walker.currentNode.textContent?.trim()) nodes.push(walker.currentNode as Text);
    for (const node of nodes) {
      const translated = document.createElement('font');
      translated.textContent = node.textContent;
      node.replaceWith(translated);
    }
  });
  await save.click();
  await expect(page.getByText(/Alterações salvas|Changes saved/)).toBeVisible();
  expect(state.updates).toHaveLength(1);
  await save.click();
  await expect.poll(() => state.updates.length).toBe(2);
  expect(errors).toEqual([]);
});

for (const width of [320, 360, 412]) {
  test(`long category paths do not widen the editor at ${width}px`, async ({ page }) => {
    await page.setViewportSize({width, height: 915});
    await setup(page);
    await page.route('http://127.0.0.1:8123/graphql/**', async route => {
      const query = route.request().postDataJSON()?.query || '';
      if (query.includes('query Categories {')) {
        const leaf = {id:'other',name:'Flash drives and portable storage accessories',active:true,subcategories:[]};
        const storage = {id:'storage-test',name:'Storage devices and accessories',active:true,subcategories:[leaf]};
        const computers = {id:'computers-test',name:'Computers and computer accessories',active:true,subcategories:[storage]};
        return respond(route,{data:{categories:[computers]}});
      }
      return route.fallback();
    });
    await page.goto('/selling/listings/drive/edit');
    const category = page.getByRole('button',{name:/Computers and computer accessories.*Storage devices/});
    await expect(category).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await category.click();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole('button',{name:/Fechar categorias|Close categories/}).click();
    await page.getByRole('textbox',{name:/^(Título|Title)$/}).focus();
    expect(await page.evaluate(()=>window.scrollX)).toBe(0);
    await page.screenshot({path:test.info().outputPath('category-width.png')});
  });
}
