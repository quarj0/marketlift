"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { usePendingSavedListingIds } from "@/hooks/use-pending-saved-listing-ids";
import { useAuth } from "@/providers/auth-provider";
import { socialService } from "@/services/social.service";

/**
 * Shared optimistic saved-listing state.
 *
 * A button sends exactly one mutation, never a preflight read. All listing
 * cards and detail views update immediately through the shared query cache.
 * On failure, the previous state is restored and a friendly error can be shown.
 */
export function useSavedListingAction(listingId: string) {
  const { isAuthenticated } = useAuth();
  const client = useQueryClient();
  const key = ["saved-listing-ids"] as const;
  const query = useQuery({
    queryKey: key,
    queryFn: socialService.getSavedIds,
    enabled: isAuthenticated,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
  const mutationKey = ["saved-listing-action", listingId] as const;
  const pendingSavedIds = usePendingSavedListingIds();
  // A removal from SavedPage and a ListingCard heart for the same listing
  // must not issue conflicting save/unsave requests concurrently.
  const isListingBusy = pendingSavedIds.includes(listingId);
  const saved = query.data?.includes(listingId) ?? false;
  const mutation = useMutation({
    mutationKey,
    mutationFn: async (shouldSave: boolean) => {
      const completed = await socialService.setSaved(listingId, shouldSave);
      if (!completed) throw new Error("Saved listing update was not confirmed.");
      return shouldSave;
    },
    onMutate: async (shouldSave) => {
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<string[]>(key);
      client.setQueryData<string[]>(key, (current = []) =>
        shouldSave
          ? [...new Set([...current, listingId])]
          : current.filter((id) => id !== listingId),
      );
      return { wasSaved: previous?.includes(listingId) ?? false };
    },
    onError: (_error, _shouldSave, context) => {
      // Roll back only this listing. Other cards may have completed their
      // optimistic saves while this request was in flight.
      if (!context) return;
      client.setQueryData<string[]>(key, (current = []) =>
        context.wasSaved
          ? [...new Set([...current, listingId])]
          : current.filter((id) => id !== listingId),
      );
    },
    onSettled: () => {
      // Reconcile once the last concurrent save finishes so an earlier
      // response cannot overwrite an optimistic change on another card.
      if (client.isMutating({ mutationKey: ["saved-listing-action"] }) === 1) {
        void client.invalidateQueries({ queryKey: key });
        void client.invalidateQueries({ queryKey: ["saved-listings"] });
        void client.invalidateQueries({ queryKey: ["marketplace", "recommendations"] });
      }
    },
  });

  return {
    saved,
    isLoading: isAuthenticated && query.isLoading,
    isPending: isListingBusy || mutation.isPending,
    error: mutation.error ?? query.error,
    toggle: () => {
      if (!isAuthenticated || !listingId || isListingBusy || query.isLoading) return;
      if (query.isError) { void query.refetch(); return; }
      mutation.mutate(!saved);
    },
  };
}
