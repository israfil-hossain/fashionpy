'use client';

import { createContext, use, useContext } from 'react';

import { Cart, StoreCartLineItemOptimisticUpdate } from '@/types/cart';

interface AddToCartParams {
  countryCode: string;
  offerId: string;
  optimisticItem?: { currencyCode: string; item: StoreCartLineItemOptimisticUpdate };
  quantity: number;
  metadata?: Record<string, unknown>;
  /** Buy Now path: after a gated guest logs in, resume goes straight to checkout. */
  buyNow?: boolean;
}

export interface CartContextValue {
  /** Resolves false when a guest was gated to the login popup (nothing added). */
  addToCart: (seededCart: Cart | null, params: AddToCartParams) => Promise<boolean>;
  cartPromise: Promise<Cart | null>;
  isAddingItem: boolean;
  isRemovingItem: boolean;
  isUpdatingItem: boolean;
  optimisticCart: Cart | null | undefined;
  pendingKeys: string[];
  removeCartItem: (seededCart: Cart | null, lineId: string) => Promise<void>;
  updateCartItem: (seededCart: Cart | null, lineId: string, quantity: number) => Promise<void>;
}

export const CartContext = createContext<CartContextValue | null>(null);

export const getOfferPendingKey = (
  offerId: string,
  fingerprint?: string
) => `offer:${offerId}${fingerprint ? `:${fingerprint}` : ""}`;

// Suspends until the streamed server cart resolves, so callers that render cart
// data belong under a Suspense boundary whose fallback matches their geometry.
export function useCartContext() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCartContext must be used within a CartProvider');
  }

  const seededCart = use(context.cartPromise);
  const cart = context.optimisticCart === undefined ? seededCart : context.optimisticCart;

  return {
    addToCart: (params: AddToCartParams) => context.addToCart(seededCart, params),
    cart,
    isAddingItem: context.isAddingItem,
    isLinePending: (line: { id?: string; metadata?: Record<string, unknown> | null }) => {
      const offerId = line.metadata?.offer_id;
      return (
        (!!line.id && context.pendingKeys.includes(line.id)) ||
        (typeof offerId === 'string' &&
          (context.pendingKeys.includes(getOfferPendingKey(offerId)) ||
            context.pendingKeys.some(key =>
              key.startsWith(`offer:${offerId}:`)
            )))
      );
    },
    isRemovingItem: context.isRemovingItem,
    isUpdating: context.isAddingItem || context.isRemovingItem || context.isUpdatingItem,
    isUpdatingItem: context.isUpdatingItem,
    removeCartItem: (lineId: string) => context.removeCartItem(seededCart, lineId),
    updateCartItem: (lineId: string, quantity: number) =>
      context.updateCartItem(seededCart, lineId, quantity)
  };
}
