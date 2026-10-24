import { apiRequest } from "@/lib/api-client";

export type MarketProfile = {
  code: string;
  countryCode: string;
  countryName: string;
  dialCode: string;
  locale: string;
  languageCode: string;
  currency: string;
  currencySymbol: string;
  paymentProvider: string;
  paymentMethods: string[];
  identityLabel: string;
  identityKey: string;
  locationMode: "catalog" | "geocoder";
  paymentsEnabled: boolean;
  commerceEnabled?: boolean;
  identityVerificationEnabled: boolean;
};

export type ListingMediaPolicy = {
  minListingImages: number;
  maxListingImages: number;
};

export type MarketCapabilities = {
  webPush?: { enabled: boolean };
  listingMedia?: ListingMediaPolicy;
  active: MarketProfile;
  enabledMarkets: MarketProfile[];
  commerce?: {
    enabled: boolean;
    provider: string;
  };
  payments: {
    enabled: boolean;
    provider: string;
    methods: string[];
  };
  identityVerification: {
    enabled: boolean;
    provider: string;
    label: string;
    key: string;
  };
};

export const marketService = {
  getCapabilities() {
    return apiRequest<MarketCapabilities>("/api/v1/market/");
  },
};
