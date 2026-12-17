'use client';

import { useEffect } from 'react';

import {
  clearFlashToast,
  FLASH_TOAST_EVENT,
  peekFlashToast,
  readFlashToast,
  toast
} from '@/lib/helpers/toast';

const showFlash = (flash: ReturnType<typeof peekFlashToast>) => {
  if (!flash) return;
  toast[flash.type]({ title: flash.title, description: flash.description });
};

export const ToastFlash = () => {
  useEffect(() => {
    // Wait a tick so Sonner's <Toaster> has subscribed on this fresh mount
    // (login/signup reloads happen immediately after queueing the flash).
    const timer = window.setTimeout(() => showFlash(readFlashToast()), 150);

    const onEvent = () => {
      // Keep the entry for a moment: a hard navigation (login, signup, Google
      // OAuth) reloads before this timer fires, and the next mount replays it.
      showFlash(peekFlashToast());
      window.setTimeout(clearFlashToast, 1500);
    };

    window.addEventListener(FLASH_TOAST_EVENT, onEvent);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(FLASH_TOAST_EVENT, onEvent);
    };
  }, []);

  return null;
};
