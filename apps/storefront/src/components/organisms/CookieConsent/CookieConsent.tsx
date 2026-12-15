'use client';

import { useEffect, useState } from 'react';

const CONSENT_STORAGE_KEY = 'fashionpy-consent';

const updateConsent = (granted: boolean) => {
  const consent = {
    ad_storage: granted ? 'granted' : 'denied',
    ad_user_data: granted ? 'granted' : 'denied',
    ad_personalization: granted ? 'granted' : 'denied',
    analytics_storage: granted ? 'granted' : 'denied'
  };
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  if (window.gtag) {
    window.gtag('consent', 'update', consent);
  } else {
    window.dataLayer.push(['consent', 'update', consent] as unknown as Record<string, unknown>);
  }
};

export const CookieConsent = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem(CONSENT_STORAGE_KEY)) {
        setVisible(true);
      }
    } catch {
      setVisible(true);
    }
  }, []);

  const choose = (granted: boolean) => {
    updateConsent(granted);
    try {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, granted ? 'granted' : 'denied');
    } catch {
      // storage unavailable — consent applies to this session only
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Cookie consent"
      data-testid="cookie-consent"
      className="fixed inset-x-4 bottom-4 z-[70] mx-auto max-w-xl rounded-xl border border-black/10 bg-white p-4 shadow-xl sm:inset-x-auto sm:right-6 sm:bottom-6 sm:mx-0"
    >
      <p className="text-sm text-secondary">
        We use cookies to measure visits, remember your cart and improve FashionPy. You can decline —
        shopping still works.
      </p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => choose(true)}
          className="rounded-full bg-black px-4 py-2 text-sm font-medium text-white"
          data-testid="cookie-consent-accept"
        >
          Accept
        </button>
        <button
          type="button"
          onClick={() => choose(false)}
          className="rounded-full border border-black/20 px-4 py-2 text-sm font-medium"
          data-testid="cookie-consent-decline"
        >
          Decline
        </button>
      </div>
    </div>
  );
};
