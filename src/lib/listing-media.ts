import type { Category } from "@/types";
import type { ListingMediaPolicy } from "@/services/market.service";
import { findCategoryPath } from "@/lib/category-tree";

export const MIN_LISTING_PHOTOS = 3;
export const DEFAULT_MAX_LISTING_PHOTOS = 6;

function rootForCategory(categories: Category[], categoryId: string): Category | undefined {
  for (const root of categories) {
    if (root.id === categoryId) return root;
    const stack = [...(root.subcategories ?? [])];
    while (stack.length) {
      const item = stack.pop()!;
      if (item.id === categoryId) return root;
      stack.push(...(item.subcategories ?? []));
    }
  }
  return undefined;
}

export function maxListingPhotos(categories: Category[], categoryId: string, policy?: ListingMediaPolicy): number {
  const root = rootForCategory(categories, categoryId);
  if (root?.id === "vehicles") return 10;
  if (root?.id === "properties" || root?.id === "property") return 7;
  return policy?.maxListingImages ?? DEFAULT_MAX_LISTING_PHOTOS;
}

/** Text-first categories should not require unrelated product photos. */
export function minListingPhotos(categories: Category[], categoryId: string, policy?: ListingMediaPolicy): number {
  const configured = [...(findCategoryPath(categories, categoryId) ?? [])].reverse().find(item => item.minimumImages !== undefined)?.minimumImages;
  if (configured !== undefined) return configured;
  const root = rootForCategory(categories, categoryId);
  return root && ["jobs", "services"].includes(root.id) ? 0 : (policy?.minListingImages ?? MIN_LISTING_PHOTOS);
}
