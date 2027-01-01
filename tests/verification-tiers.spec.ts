import { expect, test, type Page } from '@playwright/test';
import { market, mockApi, respond } from './fixtures';

const tier1 = { id: 'tier-one', tier: 1, legalName: 'Seller One', birthDate: '1992-04-15', status: 'verified', identityCountryCode: 'BR', identityType: 'cpf', identityMasked: '***.***.***-25', submittedAt: '2026-10-23T00:00:00Z', riskFlags: [] };
const tier2 = { ...tier1, id: 'tier-two', tier: 2, status: 'pending', verificationUrl: 'https://verify.didit.me/session/test' };

async function setup(page: Page, initial: { tier1: typeof tier1 | null; tier2: typeof tier2 | null }) {
  await mockApi(page, true);
  const state = { ...initial, detailsAvailable: true, paymentsAvailable: true, paymentIdentityVerified: false };
  const submissions: Record<string, unknown>[] = [];
  await page.route('http://127.0.0.1:8123/**/market/**', route => respond(route, { active: { ...market, identityVerificationEnabled: true }, enabledMarkets: [{ ...market, identityVerificationEnabled: true }], identityVerification: { enabled: true }, payments: { enabled: false } }));
  await page.route('http://127.0.0.1:8123/graphql/**', async route => {
    if (route.request().method() === 'OPTIONS') return respond(route, {});
    const body = route.request().postDataJSON() as { query: string; variables: Record<string, unknown> };
    if (body.query.includes('SellerVerificationOverview')) return respond(route, { data: { sellerVerificationOverview: state } });
    if (body.query.includes('SubmitSellerVerification')) {
      submissions.push(body.variables.input as Record<string, unknown>);
      state.tier1 = tier1;
      return respond(route, { data: { submitSellerVerification: tier1 } });
    }
    if (body.query.includes('RefreshSellerVerification')) return respond(route, { data: { refreshSellerVerification: state.tier2 } });
    if (body.query.includes('StartPaymentIdentity')) return respond(route, { data: { startPaymentIdentityVerification: { ...tier2, verificationUrl: 'https://attacker.invalid/collect' } } });
    return respond(route, { data: { myAccountSettings: {}, unreadMessageCount: 0, unreadNotificationCount: 0, notifications: [] } });
  });
  return { state, submissions };
}

test('Tier 1 requests only details, requires consent and unlocks the next tier after a server match', async ({ page }) => {
  const { submissions } = await setup(page, { tier1: null, tier2: null });
  await page.goto('/selling/verification');
  const verify = page.getByRole('button', { name: /Verificar meus dados|Verify my details/ });
  await expect(verify).toBeDisabled();
  await expect(page.locator('input[type=file]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Verificar minha identidade|Verify my identity/ })).toHaveCount(0);
  await page.getByLabel(/Nome\(s\)|First name/, { exact: true }).fill('Seller Middle');
  await page.getByLabel(/Sobrenome\(s\)|Last name \(surname\)/, { exact: true }).fill('de One');
  await page.getByLabel('CPF', { exact: true }).fill('529.982.247-25');
  await page.getByLabel(/Data de nascimento|Date of birth/).fill('1992-04-15');
  await page.getByRole('checkbox').first().check();
  await verify.click();
  await expect(page.getByText('***.***.***-25', { exact: false })).toBeVisible();
  expect(submissions).toHaveLength(1);
  expect(submissions[0]).toMatchObject({ firstName: 'Seller Middle', lastName: 'de One', identityNumber: '529.982.247-25', countryCode: 'BR', identityType: 'cpf', consent: true });
  await expect(page.getByRole('button', { name: /Verificar minha identidade|Verify my identity/ })).toBeDisabled();
});

test('callback status does not approve Tier 2 and a malicious hosted URL cannot redirect the seller', async ({ page }) => {
  await setup(page, { tier1, tier2 });
  await page.goto('/selling/verification?verification_return=1&status=Approved');
  await expect(page.getByRole('link', { name: /Configurar pagamentos|Set up payments/ })).toHaveCount(0);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: /Continuar verificação segura|Continue secure verification/ }).click();
  await expect(page.getByRole('alert').filter({ hasText: /verificação segura|secure verification link/ })).toBeVisible();
  await expect(page).toHaveURL(/\/selling\/verification/);
});

test('mobile name fields fit the screen and require both given name and surname', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const { submissions } = await setup(page, { tier1: null, tier2: null });
  await page.goto('/selling/verification');
  const first = page.getByLabel(/Nome\(s\)|First name/, { exact: true });
  const last = page.getByLabel(/Sobrenome\(s\)|Last name \(surname\)/, { exact: true });
  await expect(first).toHaveAttribute('autocomplete', 'given-name');
  await expect(last).toHaveAttribute('autocomplete', 'family-name');
  await first.fill('Seller Middle');
  await page.getByLabel('CPF', { exact: true }).fill('529.982.247-25');
  await page.getByLabel(/Data de nascimento|Date of birth/).fill('1992-04-15');
  await page.getByRole('checkbox').first().check();
  const verify = page.getByRole('button', { name: /Verificar meus dados|Verify my details/ });
  await verify.click();
  expect(submissions).toHaveLength(0);
  await last.fill('   ');
  await verify.click();
  expect(submissions).toHaveLength(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await last.fill('de One');
  await verify.click();
  await expect.poll(() => submissions.length).toBe(1);
  expect(submissions[0]).toMatchObject({ firstName: 'Seller Middle', lastName: 'de One' });
});

test('provider review preserves the seller-details tier and offers no duplicate paid verification', async ({ page }) => {
  await setup(page, { tier1, tier2: { ...tier2, status: 'review' } });
  await page.goto('/selling/verification');
  await expect(page.getByText(/Precisamos revisar|Your verification needs review/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Verificar minha identidade|Verify my identity|Continuar verificação segura|Continue secure verification/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Atualizar situação|Refresh status/ })).toBeVisible();
});


test('Brazil verification shows its steps using the current overview even when public readiness is false', async ({ page }) => {
  await setup(page, { tier1: null, tier2: null });
  await page.route('http://127.0.0.1:8123/**/market/**', route => respond(route, {
    active: market, enabledMarkets: [market], identityVerification: { enabled: false, provider: 'disabled' }, payments: { enabled: false },
  }));
  await page.goto('/selling/verification');
  await expect(page.getByRole('heading', { name: /Nível 1|Tier 1/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Nível 2|Tier 2/ })).toBeVisible();
  await expect(page.getByLabel('CPF', { exact: true })).toBeVisible();
  await expect(page.getByText(/production review|coming soon|revisão de produção/i)).toHaveCount(0);
});

test('unavailable verification still shows the tiers without collecting identity details', async ({ page }) => {
  const { state } = await setup(page, { tier1: null, tier2: null });
  state.detailsAvailable = false;
  state.paymentsAvailable = false;
  await page.goto('/selling/verification');
  await expect(page.getByRole('heading', { name: /Nível 1|Tier 1/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Nível 2|Tier 2/ })).toBeVisible();
  await expect(page.getByText(/indisponível no momento|currently unavailable/)).toBeVisible();
  await expect(page.getByLabel('CPF', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Verificar meus dados|Verify my details|Verificar minha identidade|Verify my identity/ })).toHaveCount(0);
});
