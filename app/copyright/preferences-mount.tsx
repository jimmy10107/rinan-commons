'use client';

import { useEffect, useRef } from 'react';

/** The legacy preference widget must attach only after React hydration.
 * Consent storage and the existing controls remain owned by track.js. */
export function PreferencesMount() {
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!mount.current) return;
    mount.current.dataset.rinanHydrated = 'true';
    window.dispatchEvent(new Event('rinan:page'));
  }, []);
  return <div id="website-privacy-controls" ref={mount} />;
}
