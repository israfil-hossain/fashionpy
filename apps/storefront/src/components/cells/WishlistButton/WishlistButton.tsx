'use client'

import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { useRouter } from 'next/navigation'

import { HttpTypes } from '@medusajs/types'

import { Button } from '@/components/atoms'
import { useWishlistContext } from '@/components/providers'
import { RESUME_INTENT_EVENT, useAuthContext, type PendingIntent } from '@/components/providers/Auth/AuthProvider'
import { HeartFilledIcon, HeartIcon } from '@/icons'
import { addWishlistItem, removeWishlistItem } from '@/lib/data/wishlist'
import { toast } from '@/lib/helpers/toast'
import { cn } from '@/lib/utils'
import { Wishlist } from '@/types/wishlist'

export const WishlistButton = ({
  productId,
  wishlist,
  user,
  className,
}: {
  productId: string
  wishlist?: Wishlist[]
  user?: HttpTypes.StoreCustomer | null
  className?: string
}) => {
  const router = useRouter()
  const context = useWishlistContext()
  const auth = useAuthContext()
  const [isWishlistAdding, setIsWishlistAdding] = useState(false)
  const [localWishlisted, setLocalWishlisted] = useState<boolean | undefined>(
    undefined
  )

  const usesProps = wishlist !== undefined

  useEffect(() => {
    if (!usesProps) return
    setLocalWishlisted(
      wishlist?.[0]?.products?.some(item => item.id === productId) ?? false
    )
  }, [usesProps, wishlist, productId])

  const isWishlisted =
    localWishlisted ??
    (usesProps ? false : context?.isWishlisted(productId) ?? false)
  const hasUser = Boolean(user?.id || context?.customerId)

  const handleClick = async (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()

    if (!usesProps && !context?.loaded) return

    if (!hasUser) {
      // Login is required to wishlist: guests get the popup, and the tap
      // replays after sign-in (see the resume listener below).
      const loggedIn = auth ? await auth.ensureLoggedIn() : false
      if (!loggedIn) {
        auth?.requireLogin({ kind: 'wishlist', productId })
        return
      }
    }

    if (!usesProps) {
      if (!context?.loaded) return
      await context.toggle(productId)
      return
    }

    try {
      setIsWishlistAdding(true)
      const result = isWishlisted
        ? await removeWishlistItem({ reference_id: productId })
        : await addWishlistItem({
            reference_id: productId,
            reference: 'product',
          })

      if (!result.ok) {
        setLocalWishlisted(isWishlisted)
        context?.setWishlisted(productId, isWishlisted)
        toast.error({
          title: isWishlisted ? 'Could not remove item' : 'Could not add item',
          description: 'Please try again in a moment.'
        })
        return
      }

      setLocalWishlisted(!isWishlisted)
      context?.setWishlisted(productId, !isWishlisted)
      toast.success({
        title: isWishlisted ? 'Removed from wishlist' : 'Added to wishlist',
        description: isWishlisted
          ? 'The item was removed from your saved products.'
          : 'Find it any time under My Wishlist.'
      })
      router.refresh()
    } catch (error) {
      console.error(error)
    } finally {
      setIsWishlistAdding(false)
    }
  }

  // Replay a wishlist tap that was gated behind the login popup and
  // survived the post-login reload in sessionStorage.
  const handleClickRef = useRef(handleClick)
  handleClickRef.current = handleClick
  useEffect(() => {
    const handler = (event: Event) => {
      const intent = (event as CustomEvent<PendingIntent>).detail
      if (!intent || intent.kind !== 'wishlist' || intent.productId !== productId) return
      void handleClickRef.current({
        preventDefault: () => undefined,
        stopPropagation: () => undefined,
      } as MouseEvent<HTMLButtonElement>)
    }
    window.addEventListener(RESUME_INTENT_EVENT, handler)
    return () => window.removeEventListener(RESUME_INTENT_EVENT, handler)
  }, [productId])

  return (
    <Button
      onClick={handleClick}
      variant="tonal"
      aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
      title={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
      className={cn(
        'w-10 h-10 p-0 flex items-center justify-center',
        className
      )}
      loading={isWishlistAdding}
      disabled={isWishlistAdding}
      data-testid="wishlist-button"
    >
      {isWishlisted ? <HeartFilledIcon size={20} /> : <HeartIcon size={20} />}
    </Button>
  )
}
