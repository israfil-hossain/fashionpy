'use client';

import { useEffect, useRef } from 'react';

import { trackEvent } from '@/lib/analytics/track';

/** Fires one dataLayer event on mount (view_item / purchase / begin_checkout). */
export const ViewItemTracker = ({
  event,
  dedupeKey,
  params
}: {
  event: string;
  dedupeKey: string;
  params: Record<string, unknown>;
}) => {
  const fired = useRef(false);

  useEffect(() => {
    if (fired.current) return;
    fired.current = true;
    const key = `fashionpy-tracked-${dedupeKey}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, '1');
    } catch {
      // sessionStorage unavailable — ref guard above still prevents refires
    }
    trackEvent(event, params);
    // params are computed by the server parent for this mount only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
};
