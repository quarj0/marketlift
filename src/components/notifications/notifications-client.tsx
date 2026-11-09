'use client';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';

import { MarketplaceShell } from '@/components/layout/marketplace-shell';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/providers/locale-provider';
import { formatRelativeDate } from '@/lib/utils';
import { socialService } from '@/services/social.service';

export function NotificationsClient() {
  const { t, locale } = useLocale();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['notifications'],
    queryFn: () => socialService.getNotifications(),
  });

  const markAll = useMutation({
    mutationFn: () => socialService.markAllRead(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  return (
    <MarketplaceShell>
      <main className="mx-auto max-w-3xl px-4 py-5 pb-24 sm:py-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 basis-48">
            <h1 className="text-2xl font-extrabold">{t('notifications.title')}</h1>
            <p className="text-sm text-slate-500">{t('notifications.body')}</p>
          </div>
          <Button variant="ghost" className="px-2 text-brand-700 shadow-none" onClick={() => markAll.mutate()} disabled={markAll.isPending}>
            <CheckCheck className="size-4" />
            {t('notifications.markAll')}
          </Button>
        </div>

        <div className="mt-4 overflow-hidden rounded-xl border bg-white">
          {query.data?.length ? (
            query.data.map((notification) => (
              <Link
                href={notification.href || '#'}
                key={notification.id}
                onClick={() => socialService.markRead(notification.id)}
                className={`flex items-start gap-3 border-b px-3 py-4 sm:px-4 last:border-0 ${!notification.read ? 'bg-brand-50/50' : ''}`}
              >
                <Bell className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
                    <p className="min-w-0 text-sm font-semibold [overflow-wrap:anywhere]">{notification.title}</p>
                    <span className="shrink-0 text-xs text-slate-500">{formatRelativeDate(notification.createdAt, locale)}</span>
                  </div>
                  <p className="mt-1 text-sm leading-5 text-slate-500 [overflow-wrap:anywhere]">{notification.body}</p>
                </div>
                {!notification.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-600" />}
              </Link>
            ))
          ) : (
            <div className="p-10 text-center text-sm text-slate-500">{t('notifications.empty')}</div>
          )}
        </div>
      </main>
    </MarketplaceShell>
  );
}
