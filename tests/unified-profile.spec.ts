import { expect, test, type Page } from "@playwright/test";
import { market, mockApi, respond, user } from "./fixtures";

async function setup(page: Page, seller = true) {
  await mockApi(page, true);
  const account = {
    id: user.id,
    name: "Private Legal Name",
    email: "private@example.com",
    phone: "+5511999999999",
    avatarUrl: "",
    bio: "Private account note",
    location: {
      countryCode: "BR",
      state: "São Paulo",
      stateCode: "SP",
      city: "São Paulo",
      district: "",
    },
    emailVerified: true,
    phoneVerified: false,
    memberSince: "2026-01-01T00:00:00Z",
  };
  const publicSeller = {
    id: "seller",
    countryCode: "BR",
    name: "Public Shop",
    phone: "",
    bio: "Public biography",
    sellerType: "individual",
    verified: false,
    memberSince: "2026-01-01T00:00:00Z",
    location: {
      countryCode: "BR",
      state: "",
      stateCode: "",
      city: "",
      district: "",
    },
    rating: 0,
    reviews: 0,
    activeListings: 0,
    storeAddress: "",
    opensAt: "",
    closesAt: "",
  };
  const privateWrites: Record<string, unknown>[] = [];
  if (!seller) {
    account.phone = "";
    account.location = {
      countryCode: "BR",
      state: "",
      stateCode: "",
      city: "",
      district: "",
    };
  }
  const publicWrites: Record<string, unknown>[] = [];
  await page.route("http://127.0.0.1:8123/api/v1/auth/session/", (route) =>
    respond(route, {
      authenticated: true,
      user: {
        ...user,
        countryCode: "BR",
        sellerProfile: seller ? user.sellerProfile : null,
      },
    }),
  );
  await page.route("http://127.0.0.1:8123/graphql/**", async (route) => {
    if (route.request().method() === "OPTIONS") return respond(route, {});
    const body = route.request().postDataJSON() as {
      query: string;
      variables?: { input?: Record<string, unknown> };
    };
    if (body.query.includes("mutation UpdateMyProfile")) {
      const patch = body.variables?.input || {};
      privateWrites.push(patch);
      if (patch.fullName) account.name = String(patch.fullName);
      if (typeof patch.countryCode === "string") {
        account.location.countryCode = patch.countryCode;
        account.location.state = String(patch.state || "");
        account.location.stateCode = String(patch.stateCode || "");
        account.location.city = String(patch.city || "");
        account.location.district = String(patch.district || "");
      }
      return respond(route, { data: { updateMyProfile: account } });
    }
    if (body.query.includes("mutation UpdateMySellerProfile")) {
      const patch = body.variables?.input || {};
      publicWrites.push(patch);
      publicSeller.name = String(patch.displayName);
      publicSeller.phone = String(patch.publicPhone);
      publicSeller.bio = String(patch.bio);
      return respond(route, { data: { updateMySellerProfile: publicSeller } });
    }
    if (body.query.includes("query MyProfile"))
      return respond(route, { data: { me: account } });
    if (body.query.includes("myAccountSettings"))
      return respond(route, {
        data: {
          myAccountSettings: {
            language: "pt-BR",
            currency: "BRL",
            showOnlineStatus: true,
            showPhoneToSellers: false,
          },
        },
      });
    if (body.query.includes("query MySellerProfile"))
      return respond(route, { data: { mySellerProfile: publicSeller } });
    if (body.query.includes("mySellerSettings"))
      return respond(route, {
        data: {
          mySellerSettings: {
            showPhone: false,
            newInquiry: true,
            listingStatus: true,
            performance: true,
            autoRenew: false,
            vacation: false,
          },
        },
      });
    if (body.query.includes("SellerVerificationOverview"))
      return respond(route, {
        data: {
          sellerVerificationOverview: {
            tier1: null,
            tier2: null,
            paymentIdentityVerified: false,
            detailsAvailable: false,
            paymentsAvailable: false,
          },
        },
      });
    return respond(route, {
      data: {
        unreadMessageCount: 0,
        unreadNotificationCount: 0,
        categories: [],
        notifications: [],
      },
    });
  });
  return { privateWrites, publicWrites };
}

test("legacy seller profile opens the unified page and preserves the privacy boundary", async ({
  page,
}) => {
  const writes = await setup(page);
  await page.goto("/selling/profile");
  await expect(page).toHaveURL(/\/account\/profile#seller-profile$/);
  await expect(page.getByRole("tab", { name: /Perfil de vendedor|Seller profile/ })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: /Dados pessoais|Personal details/, exact: true }).click();
  await expect(
    page.getByRole("heading", { name: /Dados pessoais|Personal details/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: /Perfil público de vendedor|Public seller profile/,
    }),
  ).toBeHidden();
  await expect(page.locator("#verification")).toHaveCount(0);
  await expect(
    page.getByText(/Telefone não verificado|Phone not verified/, {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByText(/Telefone verificado|Phone verified/, { exact: true }),
  ).toHaveCount(0);
  await page
    .getByLabel(/Nome completo|Full name/, { exact: true })
    .fill("Updated Legal Name");
  await page
    .getByRole("button", {
      name: /Salvar dados pessoais|Save personal details/,
    })
    .click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /Dados pessoais salvos|Personal details saved/ }),
  ).toBeVisible();
  expect(writes.privateWrites).toEqual([{ fullName: "Updated Legal Name" }]);
  expect(writes.publicWrites).toEqual([]);
  await page.getByRole("tab", { name: /Perfil de vendedor|Seller profile/ }).click();
  await expect(page.locator("#public-profile input").first()).toHaveValue(
    "Public Shop",
  );
});

test("copying a phone does not publish until the public form is explicitly saved", async ({
  page,
}) => {
  const writes = await setup(page);
  await page.goto("/account/profile#seller-profile");
  await page
    .getByRole("button", {
      name: /Copiar telefone da conta|Copy account phone/,
    })
    .click();
  expect(writes.publicWrites).toHaveLength(0);
  await page.getByLabel(/Mostrar este telefone|Show this phone/).check();
  await page
    .getByRole("button", { name: /Salvar perfil público|Save public profile/ })
    .click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /Perfil público salvo|Public profile saved/ }),
  ).toBeVisible();
  expect(writes.publicWrites).toHaveLength(1);
  expect(writes.publicWrites[0]).toMatchObject({
    publicPhone: "+5511999999999",
    showPhone: true,
  });
  expect(writes.privateWrites).toHaveLength(0);
  expect(writes.publicWrites[0]).not.toHaveProperty("email");
  expect(writes.publicWrites[0]).not.toHaveProperty("fullName");
});

test("buyers can save their name without adding a phone or location and see the selling entry point", async ({
  page,
}) => {
  const writes = await setup(page, false);
  await page.goto("/account/profile");
  await expect(
    page.getByRole("link", { name: /Começar a vender|Start selling/ }).first(),
  ).toBeVisible();
  await expect(page.locator("#public-profile")).toHaveCount(0);
  await expect(page.locator("#verification")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: /Dados pessoais|Personal details/ }),
  ).toBeVisible();
  await page
    .getByLabel(/Nome completo|Full name/, { exact: true })
    .fill("Buyer Name");
  await page
    .getByRole("button", {
      name: /Salvar dados pessoais|Save personal details/,
    })
    .click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /Dados pessoais salvos|Personal details saved/ }),
  ).toBeVisible();
  expect(writes.privateWrites).toEqual([{ fullName: "Buyer Name" }]);
});

test("mobile profile keeps private and public sections accessible without horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  await page.goto("/account/profile");
  await expect(page.locator("#public-profile")).toBeHidden();
  await page.getByRole("tab", { name: /Perfil de vendedor|Seller profile/ }).click();
  await expect(page.locator("#public-profile")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});


test("switching profile tabs preserves unsaved edits and supports keyboard navigation", async ({ page }) => {
  await setup(page);
  await page.goto("/account/profile");
  const personal = page.getByRole("tab", { name: /Dados pessoais|Personal details/, exact: true });
  const seller = page.getByRole("tab", { name: /Perfil de vendedor|Seller profile/ });
  const name = page.getByLabel(/Nome completo|Full name/, { exact: true });
  await name.fill("Unsaved Legal Name");
  await personal.focus();
  await page.keyboard.press("ArrowRight");
  await expect(seller).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#public-profile")).toBeVisible();
  await page.locator("#public-profile input").first().fill("Unsaved Shop");
  await personal.click();
  await expect(name).toHaveValue("Unsaved Legal Name");
  await expect(page.locator("#public-profile")).toBeHidden();
  await seller.click();
  await expect(page.locator("#public-profile input").first()).toHaveValue("Unsaved Shop");
  await expect(page.locator("#verification")).toHaveCount(0);
});


test("buyer can select Ghana in account country and save GH without the Brazil override", async ({ page }) => {
  const writes = await setup(page, false);
  const gh = {
    ...market,
    code: "GH", countryCode: "GH", countryName: "Ghana",
    currency: "GHS", currencySymbol: "GH₵", dialCode: "+233",
    locale: "en-GH", languageCode: "en-gb",
    paymentProvider: "paystack", paymentMethods: ["card", "mobile_money"],
    identityLabel: "Ghana Card", identityKey: "national_id",
    locationMode: "geocoder",
  };
  await page.route("http://127.0.0.1:8123/api/v1/market/", (route) =>
    respond(route, { active: market, enabledMarkets: [market, gh] }),
  );
  await page.goto("/account/profile");
  const country = page.getByRole("combobox", { name: "Country" });
  await expect(country).toHaveValue("BR");
  await country.selectOption("GH");
  await expect(country).toHaveValue("GH");
  await page.getByRole("button", {
    name: /Salvar dados pessoais|Save personal details/,
  }).click();
  await expect(page.getByRole("status").filter({
    hasText: /Dados pessoais salvos|Personal details saved/,
  })).toBeVisible();
  expect(writes.privateWrites.at(-1)).toMatchObject({
    countryCode: "GH",
    state: "", stateCode: "", city: "", district: "",
  });
});
