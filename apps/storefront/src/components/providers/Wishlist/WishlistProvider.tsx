'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useRouter } from 'next/navigation'

import {
  addWishlistItem,
  getWishlistState,
  removeWishlistItem,
} from '@/lib/data/wishlist'
import { isWishlistedProduct } from '@/lib/helpers/wishlist'

type WishlistContextValue = {
  customerId: string | null
  productIds: string[]
  loaded: boolean
  isWishlisted: (productId: string) => boolean
  setWishlisted: (productId: string, wishlisted: boolean) => void
  toggle: (productId: string) => Promise<void>
}

const GUEST_WISHLIST_KEY = 'fashionpy_guest_wishlist'

const readGuestIds = (): string[] => {
  if (typeof window === 'undefined') return []
  try {
    const parsed = JSON.parse(window.localStorage.getItem(GUEST_WISHLIST_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(id => typeof id === 'string') : []
  } catch {
    return []
  }
}

const writeGuestIds = (ids: string[]) => {
  if (typeof window === 'undefined') return
  try {
    if (ids.length) {
      window.localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(ids))
    } else {
      window.localStorage.removeItem(GUEST_WISHLIST_KEY)
    }
  } catch {
    // storage unavailable (private mode) — guest wishlist just won't persist
  }
}

const WishlistContext = createContext<WishlistContextValue | null>(null)

export const useWishlistContext = () => useContext(WishlistContext)

export function WishlistProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const [customerId, setCustomerId] = useState<string | null>(null)
  const [productIds, setProductIds] = useState<string[]>([])
  const [guestProductIds, setGuestProductIds] = useState<string[]>([])
  const [loaded, setLoaded] = useState(false)
  const mergedForRef = useRef<string | null>(null)

  useEffect(() => {
    setGuestProductIds(readGuestIds())

    let cancelled = false

    getWishlistState()
      .then(state => {
        if (cancelled) return
        setCustomerId(state.customerId)
        setProductIds(state.productIds)
        setLoaded(true)
      })
      .catch(() => {
        if (!cancelled) setLoaded(true)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const setWishlisted = useCallback(
    (productId: string, wishlisted: boolean) => {
      if (!customerId) {
        const next = wishlisted
          ? guestProductIds.includes(productId)
            ? guestProductIds
            : [...guestProductIds, productId]
          : guestProductIds.filter(id => id !== productId)
        setGuestProductIds(next)
        writeGuestIds(next)
        return
      }
      setProductIds(ids =>
        wishlisted
          ? ids.includes(productId)
            ? ids
            : [...ids, productId]
          : ids.filter(id => id !== productId)
      )
    },
    [customerId, guestProductIds]
  )

  // Guests wishlist locally; once signed in, merge those ids into the
  // account wishlist (covers email, Google, and register sign-ins alike
  // because they all land on a fresh page load with customerId set).
  useEffect(() => {
    if (!customerId || !loaded || mergedForRef.current === customerId) return
    const pendingGuestIds = readGuestIds()
    mergedForRef.current = customerId
    if (!pendingGuestIds.length) return

    let cancelled = false
    ;(async () => {
      for (const productId of pendingGuestIds) {
        if (productIds.includes(productId)) continue
        const result = await addWishlistItem({
          reference_id: productId,
          reference: 'product',
        }).catch(() => ({ ok: false }))
        if (!cancelled && result.ok) {
          setProductIds(ids =>
            ids.includes(productId) ? ids : [...ids, productId]
          )
        }
      }
      if (cancelled) return
      writeGuestIds([])
      setGuestProductIds([])
      router.refresh()
    })()

    return () => {
      cancelled = true
    }
    // Runs once per sign-in; productIds is the server snapshot at load time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId, loaded, router])

  const toggle = useCallback(
    async (productId: string) => {
      if (!loaded) return
      if (!customerId) {
        const wasWishlisted = isWishlistedProduct(guestProductIds, productId)
        setWishlisted(productId, !wasWishlisted)
        return
      }

      const wasWishlisted = isWishlistedProduct(productIds, productId)
      setWishlisted(productId, !wasWishlisted)

      try {
        const result = wasWishlisted
          ? await removeWishlistItem({ reference_id: productId })
          : await addWishlistItem({
              reference_id: productId,
              reference: 'product',
            })

        if (!result.ok) {
          setWishlisted(productId, wasWishlisted)
          return
        }
        router.refresh()
      } catch (error) {
        setWishlisted(productId, wasWishlisted)
        console.error(error)
      }
    },
    [customerId, guestProductIds, loaded, productIds, router, setWishlisted]
  )

  const value = useMemo(
    () => ({
      customerId,
      productIds: customerId ? productIds : guestProductIds,
      loaded,
      isWishlisted: (productId: string) =>
        isWishlistedProduct(customerId ? productIds : guestProductIds, productId),
      setWishlisted,
      toggle,
    }),
    [customerId, guestProductIds, loaded, productIds, setWishlisted, toggle]
  )

  return (
    <WishlistContext.Provider value={value}>
      {children}
    </WishlistContext.Provider>
  )
}
