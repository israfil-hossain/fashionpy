'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react'

import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react'

import { LoginForm } from '@/components/molecules/LoginForm/LoginForm'
import { retrieveCustomer } from '@/lib/data/customer'
import type { StoreCartLineItemOptimisticUpdate } from '@/types/cart'

export type PendingIntent =
  | {
      kind: 'cart'
      offerId: string
      quantity: number
      countryCode: string
      metadata?: Record<string, unknown>
      optimisticItem?: { currencyCode: string; item: StoreCartLineItemOptimisticUpdate }
      buyNow?: boolean
    }
  | { kind: 'wishlist'; productId: string }
  | { kind: 'view-cart' }

export const PENDING_INTENT_KEY = 'fashionpy_pending_intent'
export const RESUME_INTENT_EVENT = 'fashionpy:resume-intent'

type AuthContextValue = {
  customerId: string | null
  loaded: boolean
  isLoggedIn: boolean
  /** Resolves to true when a session exists (waits for the initial lookup). */
  ensureLoggedIn: () => Promise<boolean>
  /** Opens the login popup for guests. Returns true when already logged in. */
  requireLogin: (intent: PendingIntent) => boolean
  openLogin: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export const useAuthContext = () => useContext(AuthContext)

export function AuthProvider({ children }: PropsWithChildren) {
  const [customerId, setCustomerId] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const customerRef = useRef<string | null>(null)
  const readyRef = useRef<Promise<string | null>>(Promise.resolve(null))

  useEffect(() => {
    let cancelled = false
    readyRef.current = retrieveCustomer()
      .then(customer => {
        if (cancelled) return null
        setCustomerId(customer?.id ?? null)
        customerRef.current = customer?.id ?? null
        setLoaded(true)
        return customer?.id ?? null
      })
      .catch(() => {
        if (!cancelled) setLoaded(true)
        return null
      })

    return () => {
      cancelled = true
    }
  }, [])

  // After a popup/OAuth sign-in the page reloads with a session; replay the
  // action the guest originally tapped. CartProvider and WishlistButton
  // listen for this event and execute their piece.
  useEffect(() => {
    if (!loaded || !customerId) return
    let raw: string | null = null
    try {
      raw = sessionStorage.getItem(PENDING_INTENT_KEY)
      if (raw) sessionStorage.removeItem(PENDING_INTENT_KEY)
    } catch {
      return
    }
    if (!raw) return
    try {
      const intent = JSON.parse(raw) as PendingIntent
      window.dispatchEvent(new CustomEvent(RESUME_INTENT_EVENT, { detail: intent }))
    } catch {
      // Corrupt/stale intent — the buyer can simply tap the button again.
    }
  }, [loaded, customerId])

  const ensureLoggedIn = useCallback(async () => {
    if (customerRef.current) return true
    const id = await readyRef.current
    return Boolean(id)
  }, [])

  const requireLogin = useCallback((intent: PendingIntent) => {
    if (customerRef.current) return true
    try {
      sessionStorage.setItem(PENDING_INTENT_KEY, JSON.stringify(intent))
    } catch {
      // Storage unavailable (private mode): popup still opens, resume is lost.
    }
    setIsOpen(true)
    return false
  }, [])

  const openLogin = useCallback(() => setIsOpen(true), [])

  const handleLoginSuccess = useCallback(async () => {
    setIsOpen(false)
    // Full reload mirrors the login page: every provider (cart seed,
    // wishlist state) re-reads the fresh session, then the resume effect
    // above replays the pending intent.
    window.location.reload()
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      customerId,
      loaded,
      isLoggedIn: Boolean(customerId),
      ensureLoggedIn,
      requireLogin,
      openLogin,
    }),
    [customerId, loaded, ensureLoggedIn, requireLogin, openLogin]
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
      <Dialog open={isOpen} onClose={setIsOpen} className="relative z-[70]">
        <DialogBackdrop className="fixed inset-0 bg-black/50" />
        <div className="fixed inset-0 flex items-center justify-center p-4">
          <DialogPanel className="w-full max-w-md rounded-sm bg-primary p-4 shadow-xl">
            <DialogTitle className="heading-md mb-4 uppercase text-primary">
              Log in to continue
            </DialogTitle>
            <LoginForm modal onSuccess={handleLoginSuccess} />
          </DialogPanel>
        </div>
      </Dialog>
    </AuthContext.Provider>
  )
}
