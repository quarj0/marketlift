import { graphqlRequest } from '@/lib/api-client';
import {
  mapPayment,
  mapPlan,
  mapPromotion,
  type ApiPayment,
  type ApiPromotion,
  type ApiSellerPlan,
} from '@/lib/api-mappers';
import type { BillingCycle, PaymentMethod } from '@/types';

// A new Stripe checkout may create a customer, product, price and session.
// Allow those bounded backend calls to finish before aborting the request.
const BILLING_REQUEST_OPTIONS = { timeoutMs: 45_000 };

const PAYMENT_FIELDS = `
  id reference sellerId sellerName purpose method status amount currency provider
  providerOrderId providerStatus providerStatusDetail checkoutData planId billingCycle
  listingId promotionId createdAt paidAt failedAt refundedAt
`;

const PLAN_FIELDS = `
  id name countryCode currency monthlyPrice yearlyPrice listingLimit promotionCredits features
  visibilityWeight recommended active sortOrder
`;

export const paymentService = {
  async getReconciledPayments() {
    const payments = await paymentService.getPayments();
    // Recover completed hosted checkouts even if webhook delivery was delayed.
    // Read-only reconciliation can also recover a session ID lost after a timeout.
    // Status checks never create another Checkout session.
    const pending = payments.filter((item) => item.provider === 'stripe' && item.status === 'pending').slice(0, 10);
    const results = await Promise.allSettled(pending.map((item) => paymentService.refreshPayment(item.id)));
    const refreshed = new Map(results.flatMap((result) => result.status === 'fulfilled' ? [[result.value.id, result.value] as const] : []));
    return payments.map((item) => refreshed.get(item.id) || item);
  },

  async getPlans(countryCode?: string) {
    const data = await graphqlRequest<{ sellerPlans: ApiSellerPlan[] }>(`
      query SellerPlans($countryCode: String) { sellerPlans(countryCode: $countryCode) { ${PLAN_FIELDS} } }
    `, { countryCode: countryCode || null });
    return (data.sellerPlans || []).map(mapPlan);
  },

  async getSubscription() {
    const data = await graphqlRequest<{
      mySubscription: {
        id: string; billingCycle: BillingCycle; status: string;
        currentPeriodStart?: string | null; currentPeriodEnd?: string | null;
        cancelAtPeriodEnd: boolean; promotionCreditsRemaining: number; autoRenew: boolean; providerStatus: string;
        plan?: ApiSellerPlan | null;
      } | null;
      mySellerPlan: ApiSellerPlan | null;
    }>(`
      query MySubscription {
        mySubscription { id billingCycle status currentPeriodStart currentPeriodEnd cancelAtPeriodEnd promotionCreditsRemaining autoRenew providerStatus plan { ${PLAN_FIELDS} } }
        mySellerPlan { ${PLAN_FIELDS} }
      }
    `, {}, BILLING_REQUEST_OPTIONS);
    const plan = data.mySellerPlan || data.mySubscription?.plan;
    if (!plan) return null;
    return {
      planId: plan.id as string,
      cycle: (data.mySubscription?.billingCycle || 'monthly') as BillingCycle,
      subscriptionId: data.mySubscription?.id || null,
      subscriptionPlanId: data.mySubscription?.plan?.id || null,
      autoRenew: data.mySubscription?.autoRenew || false,
      providerStatus: data.mySubscription?.providerStatus || '',
      status: data.mySubscription?.status || 'free',
      currentPeriodEnd: data.mySubscription?.currentPeriodEnd || null,
      cancelAtPeriodEnd: data.mySubscription?.cancelAtPeriodEnd || false,
      promotionCreditsRemaining: data.mySubscription?.promotionCreditsRemaining || 0,
    };
  },

  async billingPortal(input: { planId?: string; billingCycle?: BillingCycle } = {}) {
    const data = await graphqlRequest<{ createSellerBillingPortal: string }>(`
      mutation CreateSellerBillingPortal($planId: String, $billingCycle: String) {
        createSellerBillingPortal(planId: $planId, billingCycle: $billingCycle)
      }
    `, { planId: input.planId || null, billingCycle: input.billingCycle || null }, BILLING_REQUEST_OPTIONS);
    return data.createSellerBillingPortal;
  },
  async cancelPendingPlanPayment(id: string) {
    const data = await graphqlRequest<{ cancelPendingPlanPayment: ApiPayment }>(`
      mutation CancelPendingPlanPayment($id: ID!) { cancelPendingPlanPayment(id: $id) { ${PAYMENT_FIELDS} } }
    `, { id }, BILLING_REQUEST_OPTIONS);
    return mapPayment(data.cancelPendingPlanPayment);
  },

  async cancelSubscription() {
    const data = await graphqlRequest<{ cancelMySubscription: { id: string } }>(`
      mutation CancelMySubscription {
        cancelMySubscription(atPeriodEnd: true) { id cancelAtPeriodEnd currentPeriodEnd }
      }
    `, {}, BILLING_REQUEST_OPTIONS);
    return data.cancelMySubscription;
  },

  async resumeSubscription() {
    const data = await graphqlRequest<{ resumeMySubscription: { id: string } }>(`
      mutation ResumeMySubscription {
        resumeMySubscription { id cancelAtPeriodEnd currentPeriodEnd }
      }
    `, {}, BILLING_REQUEST_OPTIONS);
    return data.resumeMySubscription;
  },

  async createSubscriptionPayment(input: {
    planId: string;
    billingCycle: BillingCycle;
    autoRenewConsent?: boolean;
    method: PaymentMethod;
    idempotencyKey?: string;
  }) {
    const data = await graphqlRequest<{ createSubscriptionPayment: ApiPayment }>(`
      mutation CreateSubscriptionPayment(
        $planId: String!
        $billingCycle: String!
        $autoRenewConsent: Boolean!
        $method: String!
        $idempotencyKey: String!
      ) {
        createSubscriptionPayment(
          planId: $planId
          billingCycle: $billingCycle
          autoRenewConsent: $autoRenewConsent
          method: $method
          idempotencyKey: $idempotencyKey
        ) { ${PAYMENT_FIELDS} }
      }
    `, { ...input, autoRenewConsent: input.autoRenewConsent ?? false, idempotencyKey: input.idempotencyKey || crypto.randomUUID() }, BILLING_REQUEST_OPTIONS);
    return mapPayment(data.createSubscriptionPayment);
  },

  async createPromotionPayment(input: {
    listingId: string;
    promotionId: string;
    method: PaymentMethod;
    idempotencyKey?: string;
  }) {
    const data = await graphqlRequest<{ createPromotionPayment: ApiPayment }>(`
      mutation CreatePromotionPayment(
        $listingId: ID!
        $promotionId: String!
        $method: String!
        $idempotencyKey: String!
      ) {
        createPromotionPayment(
          listingId: $listingId
          promotionId: $promotionId
          method: $method
          idempotencyKey: $idempotencyKey
        ) { ${PAYMENT_FIELDS} }
      }
    `, { ...input, idempotencyKey: input.idempotencyKey || crypto.randomUUID() }, BILLING_REQUEST_OPTIONS);
    return mapPayment(data.createPromotionPayment);
  },

  async refreshPayment(id: string) {
    const data = await graphqlRequest<{ refreshPayment: ApiPayment }>(`
      mutation RefreshPayment($id: ID!) {
        refreshPayment(id: $id) { ${PAYMENT_FIELDS} }
      }
    `, { id }, BILLING_REQUEST_OPTIONS);
    return mapPayment(data.refreshPayment);
  },

  async getPayments() {
    const data = await graphqlRequest<{ myPayments: ApiPayment[] }>(`
      query MyPayments { myPayments(limit: 100) { ${PAYMENT_FIELDS} } }
    `);
    return (data.myPayments || []).map(mapPayment);
  },

  async getPromotions(countryCode?: string) {
    const data = await graphqlRequest<{ promotionOptions: ApiPromotion[] }>(`
      query PromotionOptions($countryCode: String) {
        promotionOptions(countryCode: $countryCode) { id name description durationDays price countryCode currency }
      }
    `, { countryCode: countryCode || null });
    return (data.promotionOptions || []).map(mapPromotion);
  },
};
