import { graphqlRequest } from '@/lib/api-client';
import { mapReview, mapSeller, type ApiReview, type ApiSeller } from '@/lib/api-mappers';
import { SELLER_FIELDS } from '@/lib/graphql-fragments';
import type { Review, Seller, SellerType } from '@/types';

const REVIEW_FIELDS = `
  id
  sellerId
  sellerName
  sellerAvatar
  reviewerId
  reviewerName
  listingId
  listingTitle
  rating
  comment
  date
  sellerReply
`;

const SELLER_SETTINGS_FIELDS = `
  newInquiry
  listingStatus
  performance
  autoRenew
  showPhone
  vacation
`;

export type SellerReputation = {
  average: number;
  total: number;
  positivePercent: number;
  oneStar: number;
  twoStar: number;
  threeStar: number;
  fourStar: number;
  fiveStar: number;
};

export type SellerSettings = {
  newInquiry: boolean;
  listingStatus: boolean;
  performance: boolean;
  autoRenew: boolean;
  showPhone: boolean;
  vacation: boolean;
};

export const sellerService = {
  async getMyProfile(): Promise<Seller> {
    const data = await graphqlRequest<{ mySellerProfile: ApiSeller }>(
      `query MySellerProfile { mySellerProfile { ${SELLER_FIELDS} bio } }`,
    );
    return mapSeller(data.mySellerProfile);
  },
  async getSeller(id: string) {
    const data = await graphqlRequest<{ seller: ApiSeller | null }>(
      `query Seller($id: ID!) { seller(id: $id) { ${SELLER_FIELDS} } }`,
      { id },
    );
    return data.seller ? mapSeller(data.seller) : null;
  },

  async getSellers(countryCode?: string) {
    const data = await graphqlRequest<{ sellers: ApiSeller[] }>(`query Sellers { sellers(limit: 100) { ${SELLER_FIELDS} } }`);
    const sellers = data.sellers.map(mapSeller);
    return countryCode ? sellers.filter((seller) => seller.countryCode === countryCode) : sellers;
  },

  async getVerified(limit = 6, countryCode?: string) {
    const data = await graphqlRequest<{ verifiedSellers: ApiSeller[] }>(
      `query VerifiedSellers($limit: Int!) { verifiedSellers(limit: $limit) { ${SELLER_FIELDS} } }`,
      { limit },
    );
    const sellers = data.verifiedSellers.map(mapSeller);
    return countryCode ? sellers.filter((seller) => seller.countryCode === countryCode) : sellers;
  },

  async updateMyProfile(input: { displayName?: string; sellerType?: SellerType; storeAddress?: string; opensAt?: string; closesAt?: string; publicPhone?: string; publicLocation?: { state: string; stateCode: string; city: string; district: string }; bio?: string; showPhone?: boolean }): Promise<Seller> {
    const data = await graphqlRequest<{ updateMySellerProfile: ApiSeller }>(
      `mutation UpdateMySellerProfile($input: SellerProfileInput!) {
        updateMySellerProfile(input: $input) { ${SELLER_FIELDS} bio }
      }`,
      { input },
    );
    return mapSeller(data.updateMySellerProfile);
  },

  async getMySettings(): Promise<SellerSettings> {
    const data = await graphqlRequest<{ mySellerSettings: SellerSettings }>(`
      query MySellerSettings {
        mySellerSettings { ${SELLER_SETTINGS_FIELDS} }
      }
    `);
    return data.mySellerSettings;
  },

  async updateMySettings(input: Partial<SellerSettings>): Promise<SellerSettings> {
    const data = await graphqlRequest<{ updateMySellerSettings: SellerSettings }>(`
      mutation UpdateMySellerSettings($input: SellerSettingsInput!) {
        updateMySellerSettings(input: $input) { ${SELLER_SETTINGS_FIELDS} }
      }
    `, { input });
    return data.updateMySellerSettings;
  },

  async getMyReviews(): Promise<Review[]> {
    const data = await graphqlRequest<{ mySellerReviews: ApiReview[] }>(`
      query MySellerReviews {
        mySellerReviews { ${REVIEW_FIELDS} }
      }
    `);
    return (data.mySellerReviews || []).map(mapReview);
  },

  async getMyReputation(sellerId: string): Promise<SellerReputation> {
    const data = await graphqlRequest<{ sellerReputation: Partial<SellerReputation> | null }>(`
      query MySellerReputation($sellerId: ID!) {
        sellerReputation(sellerId: $sellerId) {
          average
          total
          positivePercent
          oneStar
          twoStar
          threeStar
          fourStar
          fiveStar
        }
      }
    `, { sellerId });
    const raw = data.sellerReputation || {};
    return {
      average: Number(raw.average || 0),
      total: Number(raw.total || 0),
      positivePercent: Number(raw.positivePercent || 0),
      oneStar: Number(raw.oneStar || 0),
      twoStar: Number(raw.twoStar || 0),
      threeStar: Number(raw.threeStar || 0),
      fourStar: Number(raw.fourStar || 0),
      fiveStar: Number(raw.fiveStar || 0),
    };
  },

  async replyToReview(reviewId: string, reply: string): Promise<Review> {
    const data = await graphqlRequest<{ replyToReview: ApiReview }>(`
      mutation ReplyToReview($reviewId: ID!, $reply: String!) {
        replyToReview(reviewId: $reviewId, reply: $reply) { ${REVIEW_FIELDS} }
      }
    `, { reviewId, reply });
    return mapReview(data.replyToReview);
  },
};
