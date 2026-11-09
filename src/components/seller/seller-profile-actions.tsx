'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Flag, Heart, MessageCircle } from 'lucide-react';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { messagingService } from '@/services/messaging.service';

import { AuthRequiredDialog } from '@/components/auth/auth-required-dialog';
import { ReportDialog } from '@/components/feedback/report-dialog';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/providers/auth-provider';
import { useLocale } from '@/providers/locale-provider';
import { socialService } from '@/services/social.service';
import { userFacingError } from '@/lib/api-error-messages';

export function SellerProfileActions({ sellerId, initialFollowing = false, listingId }: { sellerId: string; initialFollowing?: boolean; listingId?: string }) {
  const router = useRouter();
  const { isAuthenticated, user } = useAuth();
  const { t, locale } = useLocale();
  const [authAction, setAuthAction] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const isOwnProfile = Boolean(user?.sellerProfile?.sellerId === sellerId);
  const followKey = ['seller-follow-state', sellerId] as const;
  // Share the pending state across unmounts and remounts of this seller page.
  const followMutationKey = ['seller-follow-action', sellerId] as const;
  const followInFlight = useIsMutating({ mutationKey: followMutationKey });
  const followStateQuery = useQuery({
    queryKey: ['seller-follow-state', sellerId],
    queryFn: () => socialService.getSellerFollowState(sellerId),
    // Never start an authenticated read while a follow write is in flight.
    enabled: isAuthenticated && !isOwnProfile && followInFlight === 0,
    // The server's public snapshot is anonymous. Do not cache it as an
    // authenticated follow state or delay fetching the real user-specific value.
    placeholderData: initialFollowing,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });


  const messageMutation = useMutation({
    mutationFn: async () => {
      if (!listingId) throw new Error(locale === 'pt-BR' ? 'Abra um anúncio deste vendedor para iniciar uma conversa.' : 'Open one of this seller’s listings to start a conversation.');
      return messagingService.startConversation(listingId);
    },
    onSuccess: (conversation) => router.push(`/messages/${conversation.id}`),
  });

  const followMutation = useMutation({
    mutationKey: followMutationKey,
    mutationFn: (shouldFollow: boolean) => socialService.setFollowSeller(sellerId, shouldFollow),
    onMutate: async (shouldFollow) => {
      await queryClient.cancelQueries({ queryKey: followKey });
      const previous = queryClient.getQueryData<boolean>(followKey);
      queryClient.setQueryData(followKey, shouldFollow);
      return { previous };
    },
    onError: (_error, _wanted, context) => {
      if (context?.previous !== undefined) queryClient.setQueryData(followKey, context.previous);
      else queryClient.removeQueries({ queryKey: followKey, exact: true });
    },
    onSuccess: async (confirmed) => {
      // A query started before the mutation (possibly from another mounted
      // view) can finish late and overwrite the server-confirmed state.
      await queryClient.cancelQueries({ queryKey: followKey });
      queryClient.setQueryData(followKey, confirmed);
      void queryClient.invalidateQueries({ queryKey: ['seller-profile', sellerId] });
    },
    onSettled: () => {
      // Re-fetch only after the last mutation for this seller finishes.
      if (queryClient.isMutating({ mutationKey: followMutationKey }) === 1) {
        void queryClient.invalidateQueries({ queryKey: followKey });
      }
    },
  });

  function requireAuth(action: string, callback?: () => void) {
    if (!isAuthenticated) {
      setAuthAction(action);
      return;
    }
    callback?.();
  }

  // An anonymous SSR snapshot is not proof of the authenticated user's
  // relationship. A failed read must never enable an explicit follow/unfollow.
  const hasConfirmedFollowState =
    followStateQuery.isSuccess &&
    !followStateQuery.isPlaceholderData &&
    typeof followStateQuery.data === 'boolean';
  const following = isAuthenticated
    ? (hasConfirmedFollowState && followStateQuery.data === true)
    : initialFollowing;

  const ownProfileText = locale === 'pt-BR'
    ? 'Estas ações não estão disponíveis no seu próprio perfil de vendedor.'
    : 'These actions are not available on your own seller profile.';

  return (
    <>
      <div className="w-full sm:w-auto">
        <div className="grid gap-2 sm:flex sm:flex-wrap">
          <Button
            disabled={isOwnProfile}
            title={isOwnProfile ? ownProfileText : undefined}
            loading={messageMutation.isPending}
            loadingText={locale === 'pt-BR' ? 'Abrindo...' : 'Opening...'}
            onClick={() => requireAuth('message this seller', () => messageMutation.mutate())}
          >
            <MessageCircle className="size-4" />
            {t('seller.message')}
          </Button>

          <Button
            variant="outline"
            aria-pressed={following}
            title={isOwnProfile ? ownProfileText : undefined}
            disabled={isOwnProfile || followInFlight > 0 || followMutation.isPending || (isAuthenticated && !hasConfirmedFollowState)}
            translate="no"
            onClick={() => requireAuth('follow this seller', () => {
              if (followInFlight === 0 && !followMutation.isPending && hasConfirmedFollowState) {
                followMutation.mutate(!following);
              }
            })}
          >
            <Heart className={`size-4 ${following ? 'fill-rose-500 text-rose-500' : ''}`} />
            {following ? (locale === 'pt-BR' ? 'Deixar de seguir' : 'Unfollow') : t('seller.follow')}
          </Button>

          {isOwnProfile ? (
            <Button variant="ghost" disabled title={ownProfileText}>
              <Flag className="size-4" />
              {t('report.trigger')}
            </Button>
          ) : (
            <ReportDialog targetType="seller" targetId={sellerId} />
          )}
        </div>

        {isOwnProfile && (
          <p className="mt-2 max-w-sm text-xs text-slate-500" role="status">
            {ownProfileText}
          </p>
        )}

        {messageMutation.isError && !isOwnProfile && (
          <p className="mt-2 max-w-sm rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700" role="alert">
            {userFacingError(messageMutation.error, locale, locale === 'pt-BR' ? 'Não foi possível abrir a conversa.' : 'Unable to open the conversation.')}
          </p>
        )}

        {isAuthenticated && !isOwnProfile && followStateQuery.isError && (
          <div role="alert" className="mt-2 flex max-w-sm flex-wrap items-center gap-2 text-xs text-rose-700">
            <span>
              {userFacingError(
                followStateQuery.error,
                locale,
                locale === 'pt-BR' ? 'Não foi possível verificar se você segue este vendedor.' : 'Unable to verify whether you follow this seller.',
              )}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={followStateQuery.isFetching}
              onClick={() => void followStateQuery.refetch()}
            >
              {locale === 'pt-BR' ? 'Tentar novamente' : 'Retry'}
            </Button>
          </div>
        )}

        {followMutation.isError && !isOwnProfile && (
          <p className="mt-2 max-w-sm rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700" role="alert">
            {userFacingError(followMutation.error, locale, locale === 'pt-BR' ? 'Não foi possível atualizar este acompanhamento.' : 'Unable to update this follow.')}
          </p>
        )}
      </div>

      <AuthRequiredDialog
        open={Boolean(authAction)}
        onClose={() => setAuthAction(null)}
        action={authAction || 'continue'}
      />
    </>
  );
}
