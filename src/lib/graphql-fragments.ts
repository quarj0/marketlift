export const SELLER_FIELDS = `
  id
  name
  avatarUrl
  phone
  verified
  sellerType
  isSuspended
  rating
  reviews
  positiveReviewPercent
  responseRate
  activeListings
  followerCount
  isFollowed
  memberSince
  countryCode
  storeAddress
  opensAt
  closesAt
  location { countryCode state stateCode city district }
`;

export const LISTING_FIELDS = `
  id
  slug
  title
  description
  price
  category
  categoryName
  categorySchemaVersion
  condition
  location { countryCode state stateCode city district }
  images
  videoUrl
  seller { ${SELLER_FIELDS} }
  createdAt
  expiresAt
  status
  views
  negotiable
  attributes
  featured
  topSearch
  homepage
  urgent
  favorites
  inquiries
  sellerDeletedAt
`;

export const CATEGORY_FIELDS = `
  id
  name
  icon
  imageUrl
  active
  minimumImages
  searchKeywords
  schemaVersion
  description
  pricing { mode label placeholder }
  condition { enabled required options }
  fields {
    id label type required filterable allowCustomValue dependsOn lazyOptions optionCount placeholder helpText uiGroup unit min max step
    options { value label }
  }
  subcategories {
    id name icon imageUrl active minimumImages searchKeywords
    subcategories {
      id name icon imageUrl active minimumImages searchKeywords
      subcategories {
        id name icon imageUrl active minimumImages searchKeywords
      }
    }
  }
`;
