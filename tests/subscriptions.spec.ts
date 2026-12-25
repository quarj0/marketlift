import { expect, test, type Page } from '@playwright/test';
import { categories, market, mockApi, respond, user } from './fixtures';

// Route-based synthetic API responses must bypass the production service worker.
test.use({ serviceWorkers: 'block' });

const free = { id: 'free', name: 'Free', countryCode: 'BR', currency: 'BRL', monthlyPrice: 0, yearlyPrice: 0, listingLimit: 15, promotionCredits: 0, features: [], visibilityWeight: 1, active: true };
const pro = { ...free, id: 'pro', name: 'Pro', monthlyPrice: 89.9, yearlyPrice: 899, listingLimit: 200, promotionCredits: 4 };

async function setup(page: Page, subscribed = false) {
  await mockApi(page, true);
  let cancelled = false;
  let consent = false;
  let cycle = '';
  const enabled = { ...market, paymentProvider: 'stripe', paymentMethods: ['card'], paymentsEnabled: true };
  await page.route('http://127.0.0.1:8123/api/v1/market/', (route) => respond(route, { active: enabled, enabledMarkets: [enabled], payments: { enabled: true, provider: 'stripe', methods: ['card'] }, identityVerification: { enabled: false } }));
  await page.route('http://127.0.0.1:8123/api/v1/auth/session/', (route) => respond(route, { authenticated: true, user: { ...user, countryCode: 'BR' } }));
  await page.route('http://127.0.0.1:8123/graphql/**', (route) => {
    if (route.request().method() === 'OPTIONS') return respond(route, {});
    const body = route.request().postDataJSON() as { query: string; variables: { autoRenewConsent?: boolean; billingCycle?: string } };
    const q = body.query;
    if (q.includes('query SellerPlans')) return respond(route, { data: { sellerPlans: [free, pro] } });
    if (q.includes('query MySubscription')) return respond(route, { data: { mySellerPlan: subscribed ? pro : free, mySubscription: subscribed ? { id: 'sub-one', plan: pro, billingCycle: 'monthly', status: 'active', currentPeriodEnd: '2026-11-24T00:00:00Z', cancelAtPeriodEnd: cancelled, autoRenew: true, providerStatus: 'active', promotionCreditsRemaining: 3 } : null } });
    if (q.includes('mutation CancelMySubscription')) { cancelled = true; return respond(route, { data: { cancelMySubscription: { id: 'sub-one' } } }); }
    if (q.includes('mutation ResumeMySubscription')) { cancelled = false; return respond(route, { data: { resumeMySubscription: { id: 'sub-one' } } }); }
    if (q.includes('query MyPayments')) return respond(route, { data: { myPayments: [] } });
    if (q.includes('mutation CreateSubscriptionPayment')) {
      consent = body.variables.autoRenewConsent === true;
      cycle = body.variables.billingCycle || '';
      return respond(route, { data: { createSubscriptionPayment: { id: 'pay-one', reference: 'ML-ONE', purpose: 'subscription', method: 'card', status: 'pending', amount: 899, currency: 'BRL', provider: 'stripe', checkoutData: { authorization_url: 'https://checkout.stripe.com/c/pay/plan' }, planId: 'pro', billingCycle: 'yearly', createdAt: '2026-10-24T00:00:00Z' } } });
    }
    if (q.includes('mutation CreateSellerBillingPortal')) return respond(route, { data: { createSellerBillingPortal: 'https://billing.stripe.com/p/session/test' } });
    return respond(route, { data: { categories, mySavedListingIds: [], unreadMessageCount: 0, unreadNotificationCount: 0, myAccountSettings: { language: 'pt-BR' } } });
  });
  await page.route('https://checkout.stripe.com/**', (route) => route.fulfill({ contentType: 'text/html', body: 'Stripe Checkout' }));
  await page.route('https://billing.stripe.com/**', (route) => route.fulfill({ contentType: 'text/html', body: 'Stripe Billing' }));
  return { consent: () => consent, cycle: () => cycle };
}

test('annual subscription requires renewal consent and opens Stripe checkout', async ({ page }) => {
  const state = await setup(page);
  await page.goto('/selling/checkout?plan=pro&cycle=yearly');
  const pay = page.getByRole('button', { name: /Pagar|Pay / });
  await expect(pay).toBeDisabled();
  await page.getByRole('checkbox').check();
  await pay.click();
  await expect(page).toHaveURL('https://checkout.stripe.com/c/pay/plan');
  expect(state.consent()).toBe(true);
  expect(state.cycle()).toBe('yearly');
});

test('Free downgrade schedules cancellation and can be undone', async ({ page }) => {
  await setup(page, true);
  await page.goto('/selling/plan');
  await page.getByRole('button', { name: /Mudar para Free|Switch to Free/, exact: true }).click();
  await page.getByRole('button', { name: /Confirmar mudança|Confirm switch/ }).click();
  await expect(page.getByText(/Mudança para Free agendada|Switch to Free scheduled/)).toBeVisible();
  await page.getByRole('button', { name: /Manter plano|Keep plan/ }).click();
  await expect(page.getByText(/Mudança para Free agendada|Switch to Free scheduled/)).toHaveCount(0);
  await expect(page.getByText(/Seu plano: Pro|Your plan: Pro/)).toBeVisible();
});

test('existing subscriptions open Stripe billing management', async ({ page }) => {
  await setup(page, true);
  await page.goto('/selling/plan');
  await page.getByRole('button', { name: /Gerenciar cobrança e cartão|Manage billing and card/ }).click();
  await expect(page).toHaveURL('https://billing.stripe.com/p/session/test');
});

test('an invalid plan cannot start a payment', async ({ page }) => {
  await setup(page);
  await page.goto('/selling/checkout?plan=unknown&cycle=monthly');
  await expect(page.getByRole('heading', { name: /Plano indisponível|Plan unavailable/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Pagar|Pay / })).toHaveCount(0);
});

test('checkout tolerates a provider response beyond the normal API deadline', async ({ page }) => {
  await setup(page);
  await page.route('http://127.0.0.1:8123/graphql/**', async route => {
    if (route.request().method() !== 'POST') return route.fallback();
    const { query } = route.request().postDataJSON();
    if (!query.includes('mutation CreateSubscriptionPayment')) return route.fallback();
    // A first-time checkout can make four Stripe calls. It must survive the
    // generic API client's 15-second deadline without cancelling the attempt.
    await new Promise(resolve => setTimeout(resolve, 16_000));
    return respond(route, { data: { createSubscriptionPayment: {
      id: 'pay-slow', reference: 'ML-SLOW', purpose: 'subscription', method: 'card',
      status: 'pending', amount: 899, currency: 'BRL', provider: 'stripe',
      checkoutData: { authorization_url: 'https://checkout.stripe.com/c/pay/slow' },
      planId: 'pro', billingCycle: 'yearly', createdAt: '2026-11-11T00:00:00Z',
    } } });
  });
  await page.goto('/selling/checkout?plan=pro&cycle=yearly');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: /Pagar|Pay / }).click();
  await expect(page).toHaveURL('https://checkout.stripe.com/c/pay/slow', { timeout: 25_000 });
});

test('pending checkout confirms automatically without retry or status controls', async ({ page }) => {
  await setup(page);
  let checks = 0;
  let paid = false;
  let checkouts = 0;
  await page.route('http://127.0.0.1:8123/graphql/**', async route => {
    if (route.request().method() !== 'POST') return route.fallback();
    const { query } = route.request().postDataJSON();
    if (query.includes('mutation CreateSubscriptionPayment')) checkouts++;
    if (!query.includes('mutation RefreshPayment')) return route.fallback();
    checks++;
    return respond(route, { data: { refreshPayment: {
      id: 'pay-pending', reference: 'ML-PENDING', purpose: 'subscription', method: 'card',
      status: paid ? 'paid' : 'pending', amount: 899, currency: 'BRL', provider: 'stripe',
      providerOrderId: paid ? 'cs_confirmed' : '', checkoutData: {}, planId: 'pro',
      billingCycle: 'yearly', createdAt: '2026-11-11T00:00:00Z',
    } } });
  });
  await page.goto('/selling/checkout?plan=pro&cycle=yearly&payment=pay-pending');
  await expect(page.getByText(/Pagamento aguardando confirmação|Waiting for payment confirmation/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Retry|Tentar|Check payment|Verificar pagamento|Refresh|Atualizar/ })).toHaveCount(0);
  paid = true;
  await expect(page.getByRole('heading', { name: /Plano ativado com sucesso|Plan activated successfully/ })).toBeVisible();
  expect(checks).toBeGreaterThan(1);
  expect(checkouts).toBe(0);
  const finalChecks = checks;
  await page.clock.install();
  await page.clock.fastForward(15_000);
  expect(checks).toBe(finalChecks);
});

for (const status of ['failed', 'cancelled'] as const) {
  test(`confirmed ${status} checkout shows a terminal result without another payment action`, async ({ page }) => {
    await setup(page);
    let checkouts = 0;
    await page.route('http://127.0.0.1:8123/graphql/**', async route => {
      if (route.request().method() !== 'POST') return route.fallback();
      const { query } = route.request().postDataJSON();
      if (query.includes('mutation CreateSubscriptionPayment')) checkouts++;
      if (!query.includes('mutation RefreshPayment')) return route.fallback();
      return respond(route, { data: { refreshPayment: {
        id: 'pay-terminal', reference: 'ML-TERMINAL', purpose: 'subscription', method: 'card',
        status, amount: 899, currency: 'BRL', provider: 'stripe', checkoutData: {},
        planId: 'pro', billingCycle: 'yearly', createdAt: '2026-11-11T00:00:00Z',
      } } });
    });
    await page.goto('/selling/checkout?plan=pro&cycle=yearly&payment=pay-terminal');
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByRole('button', { name: /Retry|Tentar|Check payment|Verificar pagamento|Refresh|Atualizar|Pay |Pagar/ })).toHaveCount(0);
    expect(checkouts).toBe(0);
  });
}

test('one pay action submits exactly once and leaves confirmation to Stripe', async ({ page }) => {
  await setup(page);
  let checkouts = 0;
  const pending = { id: 'pay-once', reference: 'ML-ONCE', purpose: 'subscription', method: 'card', status: 'pending', amount: 899, currency: 'BRL', provider: 'stripe', checkoutData: {}, planId: 'pro', billingCycle: 'yearly', createdAt: '2026-11-11T00:00:00Z' };
  await page.route('http://127.0.0.1:8123/graphql/**', async route => {
    if (route.request().method() !== 'POST') return route.fallback();
    const { query } = route.request().postDataJSON();
    if (query.includes('mutation CreateSubscriptionPayment')) { checkouts++; return respond(route, { data: { createSubscriptionPayment: pending } }); }
    if (query.includes('mutation RefreshPayment')) return respond(route, { data: { refreshPayment: pending } });
    return route.fallback();
  });
  await page.goto('/selling/checkout?plan=pro&cycle=yearly');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: /Pagar|Pay / }).evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
  await expect(page.getByText(/Pagamento aguardando confirmação|Waiting for payment confirmation/)).toBeVisible();
  expect(checkouts).toBe(1);
  await expect(page.getByRole('button', { name: /Retry|Tentar|Check payment|Verificar pagamento|Refresh|Atualizar/ })).toHaveCount(0);
});
