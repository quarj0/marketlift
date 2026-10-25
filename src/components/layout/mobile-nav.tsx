'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Home, MessageCircle, Plus, Search, UserRound } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/providers/auth-provider';
import { useLocale } from '@/providers/locale-provider';

export function MobileNav() {
  const pathname = usePathname();
  const { hydrated, isAuthenticated, canSell } = useAuth();
  const { t } = useLocale();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setMounted(true);
    });

    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, []);

  const authReady = mounted && hydrated;

  const hidden =
    pathname.startsWith('/login') ||
    pathname.startsWith('/register') ||
    pathname.startsWith('/verify') ||
    pathname.startsWith('/forgot-password') ||
    pathname.startsWith('/reset-password') ||
    pathname === '/selling/listings/new' ||
    /^\/selling\/listings\/[^/]+\/edit$/.test(pathname);

  if (!authReady || !isAuthenticated || hidden) return null;

  const items = [
    { href: '/', label: t('mobile.home'), icon: Home },
    { href: '/search', label: t('mobile.search'), icon: Search },
    {
      href: canSell ? '/selling/listings/new' : '/selling/start',
      label: t('mobile.sell'),
      icon: Plus,
      primary: true,
    },
    { href: '/messages', label: t('mobile.messages'), icon: MessageCircle },
    { href: '/account/profile', label: t('mobile.profile'), icon: UserRound },
  ];

  return (
    <nav
      aria-label={t('mobile.navigation')}
      className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-5 border-t bg-white px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_30px_rgba(15,23,42,0.08)] lg:hidden"
    >
      {items.map(({ href, label, icon: Icon, primary }) => {
        const active = href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex min-h-[68px] min-w-0 flex-col items-center justify-center gap-1 px-1 text-[10px] font-bold transition sm:text-[11px]',
              active ? 'text-brand-700' : 'text-slate-500',
            )}
          >
            {primary ? (
              <span className="-mt-6 grid size-14 place-items-center rounded-full border-4 border-white bg-lift-500 text-ink-950 shadow-lg shadow-orange-950/10">
                <Icon className="size-6" aria-hidden="true" />
              </span>
            ) : (
              <Icon className={cn('size-5', active && 'stroke-[2.5]')} aria-hidden="true" />
            )}
            <span className="max-w-full truncate">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
