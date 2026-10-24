import { graphqlRequest } from '@/lib/api-client';
import { mapVerification, type ApiVerification } from '@/lib/api-mappers';

const VERIFICATION_FIELDS = `
  id sellerId sellerName identityCountryCode identityType identityMasked cpfMasked legalName birthDate documentType
  documentFrontUrl documentBackUrl selfieUrl status riskLevel riskFlags
  automatedChecks providerResult submittedAt reviewStartedAt decidedAt decisionNote
`;

export type VerificationAttempt = {
  id: string;
  status: string;
  verificationUrl?: string | null;
  providerResult?: string | null;
};
export type VerificationOverview = {
  tier1?: VerificationAttempt | null;
  tier2?: VerificationAttempt | null;
  detailsAvailable: boolean;
  paymentsAvailable: boolean;
  paymentIdentityVerified: boolean;
};
const ATTEMPT_FIELDS = 'id status verificationUrl providerResult';

export const verificationService = {
  async getOverview() {
    const data = await graphqlRequest<{ sellerVerificationOverview: VerificationOverview }>(`
      query SellerVerificationOverview {
        sellerVerificationOverview {
          tier1 { ${ATTEMPT_FIELDS} } tier2 { ${ATTEMPT_FIELDS} }
          detailsAvailable paymentsAvailable paymentIdentityVerified
        }
      }
    `);
    return data.sellerVerificationOverview;
  },
  async startPaymentIdentity(consent: boolean) {
    const data = await graphqlRequest<{ startPaymentIdentityVerification: VerificationAttempt }>(`
      mutation StartPaymentIdentityVerification($consent: Boolean!) {
        startPaymentIdentityVerification(consent: $consent) { ${ATTEMPT_FIELDS} }
      }
    `, { consent });
    return data.startPaymentIdentityVerification;
  },
  async refresh(id: string) {
    const data = await graphqlRequest<{ refreshSellerVerification: VerificationAttempt }>(`
      mutation RefreshSellerVerification($id: ID!) {
        refreshSellerVerification(id: $id) { ${ATTEMPT_FIELDS} }
      }
    `, { id });
    return data.refreshSellerVerification;
  },
  async getStatus() {
    const data = await graphqlRequest<{ mySellerVerification: ApiVerification | null }>(`
      query MySellerVerification {
        mySellerVerification { ${VERIFICATION_FIELDS} }
      }
    `);
    return data.mySellerVerification ? mapVerification(data.mySellerVerification) : null;
  },

  async submit(input: { identityNumber: string; identityType: string; countryCode: string; fullName: string; birthDate: string; consent?: boolean }) {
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
        birthDate: input.birthDate,
        consent: input.consent ?? false,
      },
    });
    return mapVerification(data.submitSellerVerification);
  },
};
