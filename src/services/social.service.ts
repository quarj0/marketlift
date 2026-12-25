import { graphqlRequest } from '@/lib/api-client';
import { realtimeClient, RealtimeUnavailableError } from '@/lib/realtime-client';
import { LISTING_FIELDS, SELLER_FIELDS } from '@/lib/graphql-fragments';
import {
  mapListing,
  mapNotification,
  mapReview,
  mapSeller,
  type ApiListing,
  type ApiNotification,
  type ApiReview,
  type ApiSeller,
} from '@/lib/api-mappers';
import type { Listing, MarketplaceReport, Review } from '@/types';

export const SELLER_LISTING_PAGE_SIZE = 24;
export type SellerListingPage = { items: Listing[]; nextOffset: number | null };

const REVIEW_FIELDS = `
  id sellerId sellerName sellerAvatar reviewerId reviewerName
  listingId listingTitle rating comment date sellerReply
`;

const REPORT_FIELDS = `
  id reference targetType targetId targetLabel reason statement priority status
  reporterName assignedTo internalNote decisionReason createdAt decidedAt
`;

type ApiMarketplaceReport = {
  id: string;
  targetType: MarketplaceReport['targetType'];
  targetId: string;
  reporterName?: string | null;
  reason: MarketplaceReport['reason'];
  statement?: string | null;
  createdAt: string;
  status: string;
};

function mapReport(raw: ApiMarketplaceReport): MarketplaceReport {
  return {
    id: String(raw.id),
    targetType: raw.targetType,
    targetId: String(raw.targetId),
    reporter: raw.reporterName || '',
    reason: raw.reason,
    description: raw.statement || '',
    createdAt: raw.createdAt,
    status:
      raw.status === 'dismissed'
        ? 'dismissed'
        : raw.status === 'resolved'
          ? 'actioned'
          : 'open',
  };
}

export const socialService = {
  async getSaved() {
    const data = await graphqlRequest<{ mySavedListings: ApiListing[] }>(`
      query MySavedListings {
        mySavedListings { ${LISTING_FIELDS} }
      }
    `);
    return (data.mySavedListings || []).map(mapListing);
  },

  async getSavedIds() {
    try {
      const data = await graphqlRequest<{ mySavedListingIds: string[] }>(`
        query MySavedListingIds { mySavedListingIds }
      `);
      return (data.mySavedListingIds || []).map(String);
    } catch (error) {
      // A temporarily older dev backend may not yet have the lightweight
      // field. Fall back narrowly without swallowing real authorization or
      // network failures.
      if (!(error instanceof Error) || !/Cannot query field ['"]mySavedListingIds['"]/.test(error.message)) throw error;
      const data = await graphqlRequest<{ mySavedListings: Array<{ id: string }> }>(`
        query LegacyMySavedListingIds { mySavedListings { id } }
      `);
      return (data.mySavedListings || []).map((listing) => String(listing.id));
    }
  },

  async saveListing(id: string) {
    const data = await graphqlRequest<{ saveListing: boolean }>(
      `mutation SaveListing($id: ID!) { saveListing(listingId: $id) }`,
      { id },
    );
    return Boolean(data.saveListing);
  },

  async unsaveListing(id: string) {
    const data = await graphqlRequest<{ unsaveListing: boolean }>(
      `mutation UnsaveListing($id: ID!) { unsaveListing(listingId: $id) }`,
      { id },
    );
    return Boolean(data.unsaveListing);
  },

  // Explicit desired state removes a full extra GET/GraphQL request per tap.
  async setSaved(id: string, shouldSave: boolean) {
    return shouldSave ? this.saveListing(id) : this.unsaveListing(id);
  },

  async toggleSaved(id: string) {
    // Legacy callers: use the cached-state hook for immediate interactions.
    const savedIds = await this.getSavedIds();
    return this.setSaved(id, !savedIds.includes(id));
  },

  async getSellerFollowState(id: string) {
    const data = await graphqlRequest<{ seller: { isFollowed: boolean } | null }>(
      `query SellerFollowState($id: ID!) { seller(id: $id) { isFollowed } }`,
      { id },
    );
    return Boolean(data.seller?.isFollowed);
  },

  async setFollowSeller(id: string, shouldFollow: boolean) {
    if (shouldFollow) {
      const data = await graphqlRequest<{ followSeller: { isFollowed: boolean } }>(
        `mutation FollowSeller($id: ID!) { followSeller(sellerId: $id) { isFollowed } }`,
        { id },
      );
      return Boolean(data.followSeller?.isFollowed);
    }
    const data = await graphqlRequest<{ unfollowSeller: { isFollowed: boolean } }>(
      `mutation UnfollowSeller($id: ID!) { unfollowSeller(sellerId: $id) { isFollowed } }`,
      { id },
    );
    return Boolean(data.unfollowSeller?.isFollowed);
  },

  async toggleFollowSeller(id: string) {
    // Legacy callers only: use the cached-state hook for interactive follow.
    const current = await this.getSellerFollowState(id);
    return this.setFollowSeller(id, !current);
  },

  // Existing public GraphQL listing filter, not an authenticated owner query.
  // Newest ordering has a stable ID tie-break, and does not restrict a seller
  // to the application's currently-selected country. A one-item lookahead
  // determines whether another page exists without an invented total.
  async getSellerListingPage(sellerId: string, offset = 0): Promise<SellerListingPage> {
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 2_147_483_600) {
      throw new Error('Invalid seller listings offset.');
    }
    const data = await graphqlRequest<{ listings: ApiListing[] }>(
      `query SellerProfileListings($sellerId: ID!, $offset: Int!, $limit: Int!) {
        listings(filters: { sellerId: $sellerId, sort: "newest" }, offset: $offset, limit: $limit) {
          ${LISTING_FIELDS}
        }
      }`,
      { sellerId, offset, limit: SELLER_LISTING_PAGE_SIZE + 1 },
    );
    const rows = data.listings || [];
    return {
      items: rows.slice(0, SELLER_LISTING_PAGE_SIZE).map(mapListing),
      nextOffset: rows.length > SELLER_LISTING_PAGE_SIZE
        ? offset + SELLER_LISTING_PAGE_SIZE
        : null,
    };
  },

  async getSellerProfile(id: string) {
    const sellerData = await graphqlRequest<{ seller: ApiSeller | null }>(
      `query SellerProfileSeller($id: ID!) {
        seller(id: $id) { ${SELLER_FIELDS} }
      }`,
      { id },
    );

    if (!sellerData.seller) return null;

    const [listingsResult, reviewsResult, bioResult] = await Promise.allSettled([
      this.getSellerListingPage(id),
      graphqlRequest<{ sellerReviews: ApiReview[] }>(
        `query SellerProfileReviews($id: ID!) {
          sellerReviews(sellerId: $id, limit: 100) { ${REVIEW_FIELDS} }
        }`,
        { id },
      ),
      // Keep public listings/profile reads compatible while the backend release
      // rolls out. Bio is optional and must not take the whole page down.
      graphqlRequest<{ seller: { bio?: string | null } | null }>(
        `query SellerProfileBio($id: ID!) { seller(id: $id) { bio } }`,
        { id },
      ),
    ]);

    const listingPage = listingsResult.status === 'fulfilled' ? listingsResult.value : null;
    const reviews =
      reviewsResult.status === 'fulfilled'
        ? (reviewsResult.value.sellerReviews || []).map(mapReview)
        : [];

    if (listingsResult.status === 'rejected') {
      console.error('Seller listings failed to load', listingsResult.reason);
    }
    if (reviewsResult.status === 'rejected') {
      console.error('Seller reviews failed to load', reviewsResult.reason);
    }

    return {
      seller: mapSeller({ ...sellerData.seller, bio: bioResult.status === 'fulfilled' ? bioResult.value.seller?.bio : undefined }),
      listingPage,
      reviews,
    };
  },

  async getReviews(sellerId: string) {
    const data = await graphqlRequest<{ sellerReviews: ApiReview[] }>(`
      query SellerReviews($sellerId: ID!) {
        sellerReviews(sellerId: $sellerId, limit: 100) { ${REVIEW_FIELDS} }
      }
    `, { sellerId });
    return (data.sellerReviews || []).map(mapReview);
  },

  async addReview(input: Omit<Review, 'id' | 'date'>) {
    const data = await graphqlRequest<{ createReview: ApiReview }>(`
      mutation CreateReview($input: CreateReviewInput!) {
        createReview(input: $input) { ${REVIEW_FIELDS} }
      }
    `, {
      input: {
        sellerId: input.sellerId,
        rating: input.rating,
        comment: input.comment,
      },
    });
    return mapReview(data.createReview);
  },

  async replyReview(id: string, reply: string) {
    const data = await graphqlRequest<{ replyToReview: ApiReview }>(`
      mutation ReplyToReview($id: ID!, $reply: String!) {
        replyToReview(reviewId: $id, reply: $reply) { ${REVIEW_FIELDS} }
      }
    `, { id, reply });
    return mapReview(data.replyToReview);
  },

  async getNotifications() {
    const data = await graphqlRequest<{ notifications: ApiNotification[] }>(`
      query Notifications {
        notifications(limit: 100) { id type title body createdAt read href data }
      }
    `);
    return (data.notifications || []).map(mapNotification);
  },

  async markRead(id: string) {
    try {
      await realtimeClient.command('notification.read', { notificationId: id });
      return true;
    } catch (error) {
      if (!(error instanceof RealtimeUnavailableError)) throw error;
    }

    const data = await graphqlRequest<{ markNotificationRead: boolean }>(`
      mutation MarkNotificationRead($id: ID!) {
        markNotificationRead(notificationId: $id)
      }
    `, { id });
    return data.markNotificationRead;
  },

  async markAllRead() {
    try {
      await realtimeClient.command('notification.read_all');
      return true;
    } catch (error) {
      if (!(error instanceof RealtimeUnavailableError)) throw error;
    }

    await graphqlRequest<{ markAllNotificationsRead: number }>(`
      mutation MarkAllNotificationsRead { markAllNotificationsRead }
    `);
    return true;
  },

  async report(input: Omit<MarketplaceReport, 'id' | 'createdAt' | 'status'>) {
    const data = await graphqlRequest<{ createReport: ApiMarketplaceReport }>(`
      mutation CreateReport($input: ReportInput!) {
        createReport(input: $input) { ${REPORT_FIELDS} }
      }
    `, {
      input: {
        targetType: input.targetType,
        targetId: input.targetId,
        reason: input.reason,
        statement: input.description,
      },
    });
    return mapReport(data.createReport);
  },

  async getReports() {
    const data = await graphqlRequest<{ myReports: ApiMarketplaceReport[] }>(`
      query MyReports { myReports(limit: 100) { ${REPORT_FIELDS} } }
    `);
    return (data.myReports || []).map(mapReport);
  },
};
