'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

export function AnalyticsNavigation() {
  const pathname = usePathname();
  useEffect(() => { window.dispatchEvent(new Event('rinan:page')); }, [pathname]);
  return null;
}

export function trackInteraction(action: string, item?: string) {
  const browser = window as Window & {
    RinanAnalytics?: { track: (action: string, item?: string) => void };
  };
  browser.RinanAnalytics?.track(action, item);
}
