"use client";

import { useMutationState } from "@tanstack/react-query";

/** Identify listing IDs with an in-flight save/unsave operation.
 * Both SavedPage removals and ListingCard hearts use the same mutation family.
 */
export function usePendingSavedListingIds(): string[] {
  return useMutationState<string>({
    filters: { mutationKey: ["saved-listing-action"], status: "pending" },
    select: (mutation) => {
      const source = mutation.options.mutationKey?.[1];
      const id = source === "saved-page-removal"
        ? mutation.state.variables
        : source;
      return typeof id === "string" ? id : "";
    },
  });
}
