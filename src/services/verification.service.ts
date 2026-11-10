import { graphqlRequest } from '@/lib/api-client';
import { mapVerification, type ApiVerification } from '@/lib/api-mappers';

const VERIFICATION_FIELDS = `
  id sellerId sellerName identityCountryCode identityType identityMasked cpfMasked legalName birthDate documentType
  tier verificationUrl
  documentFrontUrl documentBackUrl selfieUrl status riskLevel riskFlags
  automatedChecks providerResult submittedAt reviewStartedAt decidedAt decisionNote
`;

export const verificationService = {
  async getOverview() {
    const data = await graphqlRequest<{ sellerVerificationOverview: {
      tier1: ApiVerification | null; tier2: ApiVerification | null;
      detailsAvailable: boolean; paymentsAvailable: boolean; paymentIdentityVerified: boolean;
    } }>(`query SellerVerificationOverview { sellerVerificationOverview {
      tier1 { ${VERIFICATION_FIELDS} } tier2 { ${VERIFICATION_FIELDS} }
      detailsAvailable paymentsAvailable paymentIdentityVerified
    } }`);
    const value = data.sellerVerificationOverview;
    return { ...value, tier1: value.tier1 ? mapVerification(value.tier1) : null,
      tier2: value.tier2 ? mapVerification(value.tier2) : null };
  },

  async startPayments(consent: boolean) {
    const data = await graphqlRequest<{ startPaymentIdentityVerification: ApiVerification }>(`
      mutation StartPaymentIdentity($consent: Boolean!) {
        startPaymentIdentityVerification(consent: $consent) { ${VERIFICATION_FIELDS} }
      }`, { consent });
    return mapVerification(data.startPaymentIdentityVerification);
  },

  async refresh(id: string) {
    const data = await graphqlRequest<{ refreshSellerVerification: ApiVerification }>(`
      mutation RefreshSellerVerification($id: ID!) {
        refreshSellerVerification(id: $id) { ${VERIFICATION_FIELDS} }
      }`, { id });
    return mapVerification(data.refreshSellerVerification);
  },
  async getStatus() {
    const data = await graphqlRequest<{ mySellerVerification: ApiVerification | null }>(`
      query MySellerVerification {
        mySellerVerification { ${VERIFICATION_FIELDS} }
      }
    `);
    return data.mySellerVerification ? mapVerification(data.mySellerVerification) : null;
  },

  async submit(input: { identityNumber: string; identityType: string; countryCode: string; fullName?: string; firstName?: string; lastName?: string; birthDate: string; consent?: boolean }) {
    const data = await graphqlRequest<{ submitSellerVerification: ApiVerification }>(`
      mutation SubmitSellerVerification($input: VerificationSubmissionInput!) {
        submitSellerVerification(input: $input) { ${VERIFICATION_FIELDS} }
      }
    `, {
      input: {
        identityNumber: input.identityNumber,
        identityType: input.identityType,
        countryCode: input.countryCode,
        legalName: input.fullName,
        ...(input.firstName !== undefined || input.lastName !== undefined
          ? { firstName: input.firstName, lastName: input.lastName } : {}),
        birthDate: input.birthDate,
        consent: input.consent || false,
      },
    });
    return mapVerification(data.submitSellerVerification);
  },
};
