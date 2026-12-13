'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { allowedByPreferences, allowedForVercel, sanitizeEventUrl } from './vercel-telemetry-policy.js';

function permitted(path: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return allowedByPreferences({
      host: window.location.hostname,
      path,
      ownPreference: window.localStorage.getItem('rinan-first-party-consent-v1'),
      consentJSON: window.localStorage.getItem('rinan-analytics-consent-v1'),
      gpc: (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl,
      dnt: navigator.doNotTrack ?? '',
    });
  } catch {
    return false;
  }
}

/**
 * External telemetry only on verified public routes and where existing analytics
 * preferences allow it. Own D1 measurements remain independent of Vercel.
 * Do not send form values, query strings, URLs with private IDs, or arbitrary events.
 */
export function VercelTelemetry() {
  const pathname = usePathname() || '/';
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const update = () => setEnabled(permitted(pathname));
    update();
    window.addEventListener('storage', update);
    window.addEventListener('rinan:privacy-change', update);
    window.addEventListener('pageshow', update);
    return () => {
      window.removeEventListener('storage', update);
      window.removeEventListener('rinan:privacy-change', update);
      window.removeEventListener('pageshow', update);
    };
  }, [pathname]);

  if (!enabled || !allowedForVercel(pathname)) return null;

  const beforeSend = <T extends { url: string }>(event: T): T | null => {
    if (!permitted(pathname)) return null;
    const url = sanitizeEventUrl(event.url);
    return url === null ? null : { ...event, url };
  };

  return (
    <>
      <Analytics beforeSend={beforeSend} />
      <SpeedInsights beforeSend={beforeSend} sampleRate={1} />
    </>
  );
}
