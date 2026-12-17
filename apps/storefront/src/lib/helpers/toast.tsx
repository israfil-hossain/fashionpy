import { toast as sonnerToast } from 'sonner';

import { CloseIcon, DoneIcon, ErrorIcon } from '@/icons';

type ToastPayload = { description?: string; title: string };

const renderToast = {
  info: ({ description, title }: ToastPayload) => {
    sonnerToast.info(title, {
      className: 'bg-blue-100 text-blue-900',
      description
    });
  },
  success: ({ description, title }: ToastPayload) => {
    sonnerToast.success(title, {
      description,
      duration: 10000,
      icon: <DoneIcon color="rgb(20, 83, 45)" />,
      cancel: {
        label: (
          <CloseIcon
            size={22}
            color="rgba(9, 9, 9, 1)"
            className="cursor-pointer ml-auto"
          />
        ),
        onClick: () => {}
      },
      cancelButtonStyle: {
        backgroundColor: 'transparent',
        border: 'none'
      },
      classNames: {
        icon: 'self-start pt-2',
        toast: 'items-start gap-3',
        title: 'text-md text-primary'
      }
    });
  },
  error: ({ description, title }: ToastPayload) => {
    sonnerToast.error(title, {
      description,
      icon: <ErrorIcon color="rgb(155, 34, 25)" />,
      cancel: {
        label: (
          <CloseIcon
            size={22}
            color="rgba(9, 9, 9, 1)"
            className="cursor-pointer ml-auto"
          />
        ),
        onClick: () => {}
      },
      cancelButtonStyle: {
        backgroundColor: 'transparent',
        border: 'none'
      },
      classNames: {
        icon: 'self-start pt-2',
        toast: 'items-start gap-3',
        title: 'text-md text-primary'
      }
    });
  }
};

export const toast = renderToast;

/**
 * Toasts emitted right before a hard navigation/reload would be wiped with the
 * page. Queue them in sessionStorage instead and let `<ToastFlash />` replay
 * them once the destination page mounts.
 */
export const FLASH_TOAST_KEY = 'fashionpy_flash_toast';
export const FLASH_TOAST_EVENT = 'fashionpy:flash-toast';

type FlashToast = ToastPayload & { type: keyof typeof renderToast };

const writeFlashToast = (flash: FlashToast, notify = true) => {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(FLASH_TOAST_KEY, JSON.stringify(flash));
  } catch {
    return;
  }
  if (notify) {
    window.dispatchEvent(new Event(FLASH_TOAST_EVENT));
  }
};

export const peekFlashToast = (): FlashToast | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(FLASH_TOAST_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as FlashToast;
  } catch {
    return null;
  }
};

export const clearFlashToast = () => {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(FLASH_TOAST_KEY);
  } catch {
    // storage unavailable (private mode) — nothing to clear
  }
};

export const readFlashToast = (): FlashToast | null => {
  const flash = peekFlashToast();
  if (flash) clearFlashToast();
  return flash;
};

export const flashToast = {
  info: (payload: ToastPayload) => writeFlashToast({ ...payload, type: 'info' }),
  success: (payload: ToastPayload) =>
    writeFlashToast({ ...payload, type: 'success' }),
  error: (payload: ToastPayload) =>
    writeFlashToast({ ...payload, type: 'error' }),
  /**
   * For flows that end in a hard navigation/reload (email login, signup):
   * store only, so the destination page can show it after mounting. Dispatching
   * now would display it on the outgoing page and lose it on reload.
   */
  afterReload: (payload: ToastPayload) =>
    writeFlashToast({ ...payload, type: 'success' }, false)
};
