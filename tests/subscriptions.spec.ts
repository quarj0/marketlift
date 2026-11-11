import { expect, test, type Page } from '@playwright/test';
import { categories, market, mockApi, respond, user } from './fixtures';

const free = { id: 'free', name: 'Free', countryCode: 'BR', currency: 'BRL', monthlyPrice: 0, yearlyPrice: 0, listingLimit: 5, promotionCredits: 0, features: [], visibilityWeight: 1, active: true };
const pro = { ...free, id: 'pro', name: 'Pro', monthlyPrice: 89.9, yearlyPrice: 899, listingLimit: 100, promotionCredits: 4 };

async function setup(page: Page, subscribed = false) {
  await mockApi(page, true);
  let cancelled = false;
  let consent = false;
  let cycle = '';
  const enabled = { ...market, paymentProvider: 'stripe', paymentMethods: ['card'], paymentsEnabled: true };
  await page.route('http://127.0.0.1:8123/api/v1/market/', (route) => respond(route, { active: enabled, enabledMarkets: [enabled], payments: { enabled: true, provider: 'stripe', methods: ['card'] }, identityVerification: { enabled: false } }));
  await page.route('http://127.0.0.1:8123/api/v1/auth/session/', (route) => respond(route, { authenticated: true, user: { ...user, countryCode: 'BR' } }));
  await page.route('http://127.0.0.1:8123/graphql/**', (route) => {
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

test('pending Stripe subscription resumes only after the seller explicitly retries checkout', async ({ page }) => {
  await setup(page);
  const pending = {
    id: 'pay-existing', reference: 'ML-EXISTING', purpose: 'subscription',
    method: 'card', status: 'pending', amount: 89.9, currency: 'BRL',
    provider: 'stripe', checkoutData: {}, planId: 'pro', billingCycle: 'monthly',
    createdAt: '2026-11-11T00:00:00Z',
  };
  let createCalls = 0;
  let refreshCalls = 0;
  await page.route('http://127.0.0.1:8123/graphql/**', (route) => {
    const body = route.request().postDataJSON() as { query?: string };
    if (body?.query?.includes('mutation RefreshPayment')) {
      refreshCalls++;
      return respond(route, { data: { refreshPayment: pending } });
    }
    if (body?.query?.includes('mutation CreateSubscriptionPayment')) {
      createCalls++;
      return respond(route, { data: { createSubscriptionPayment: {
        ...pending, checkoutData: { authorization_url: 'https://checkout.stripe.com/c/pay/plan' },
      } } });
    }
    return route.fallback();
  });

  await page.goto('/selling/checkout?plan=pro&cycle=monthly&payment=pay-existing');
  const retry = page.getByRole('button', { name: /Tentar novamente o checkout Stripe|Retry Stripe checkout/ });
  await expect(retry).toBeVisible();
  expect(refreshCalls).toBeGreaterThan(0);
  expect(createCalls).toBe(0); // Status lookup must not create a checkout.
  await retry.click();
  await expect(page).toHaveURL('https://checkout.stripe.com/c/pay/plan');
  expect(createCalls).toBe(1);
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
