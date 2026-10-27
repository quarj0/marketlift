"use client";

import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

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
  const inFlight = useIsMutating({ mutationKey });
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
      return { previous };
    },
    onError: (_error, _shouldSave, context) => {
      if (context?.previous) client.setQueryData(key, context.previous);
      else client.removeQueries({ queryKey: key, exact: true });
    },
    onSuccess: () => {
      // Other saved-listing views reconcile in the background, not in the
      // critical path of updating the heart icon.
      void client.invalidateQueries({ queryKey: ["saved-listings"] });
    },
  });

  return {
    saved,
    isLoading: isAuthenticated && query.isLoading,
    isPending: inFlight > 0 || mutation.isPending,
    error: mutation.error ?? query.error,
    toggle: () => {
      if (!isAuthenticated || !listingId || inFlight || query.isLoading) return;
      if (query.isError) { void query.refetch(); return; }
      mutation.mutate(!saved);
    },
  };
}
