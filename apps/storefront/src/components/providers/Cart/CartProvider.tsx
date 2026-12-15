'use client';

import { PropsWithChildren, useEffect, useOptimistic, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import {
  addToCart as apiAddToCart,
  deleteLineItem as apiDeleteLineItem,
  updateLineItem as apiUpdateLineItem,
  retrieveCart
} from '@/lib/data/cart';
import { Cart, StoreCartLineItemOptimisticUpdate } from '@/types/cart';
import { toast } from '@/lib/helpers/toast';
import { RESUME_INTENT_EVENT, useAuthContext, type PendingIntent } from '../Auth/AuthProvider';

import { CartContext, type CartContextValue, getOfferPendingKey } from './context';
import { CartDrawerProvider } from './drawer';

interface CartProviderProps extends PropsWithChildren {
  cartPromise: Promise<Cart | null>;
}

type OptimisticCartAction =
  | { type: 'add'; item?: StoreCartLineItemOptimisticUpdate; currencyCode: string }
  | { type: 'update'; lineId: string; quantity: number }
  | { type: 'remove'; lineId: string };

type LineItem = StoreCartLineItemOptimisticUpdate;

function getItemsSummaryValues(items: LineItem[]) {
  return items.reduce<{ item_subtotal: number; total: number; tax_total: number }>(
    (acc, item) => ({
      item_subtotal: acc.item_subtotal + (item.subtotal || 0),
      total: acc.total + (item.total || 0),
      tax_total: acc.tax_total + (item.tax_total || 0)
    }),
    { item_subtotal: 0, total: 0, tax_total: 0 }
  );
}

function scaleLine(item: LineItem, quantity: number): LineItem {
  const current = item.quantity || 0;
  const ratio = current > 0 ? quantity / current : 0;
  return {
    ...item,
    quantity,
    subtotal: (item.subtotal || 0) * ratio,
    total: (item.total || 0) * ratio,
    tax_total: (item.tax_total || 0) * ratio
  };
}

function withItems(cart: Cart | null, items: LineItem[], currencyCode?: string): Cart {
  return {
    ...cart,
    ...getItemsSummaryValues(items),
    items,
    ...(currencyCode ? { currency_code: currencyCode } : {})
  } as Cart;
}

function applyOptimisticAction(cart: Cart | null, action: OptimisticCartAction): Cart | null {
  const currentItems = (cart?.items || []) as LineItem[];

  if (action.type === 'update') {
    return withItems(
      cart,
      currentItems.map(item => (item.id === action.lineId ? scaleLine(item, action.quantity) : item))
    );
  }

  if (action.type === 'remove') {
    return withItems(
      cart,
      currentItems.filter(item => item.id !== action.lineId)
    );
  }

  const { item: newItem, currencyCode } = action;
  if (!newItem) return cart;

  const offerId = newItem.metadata?.offer_id;
  const fingerprint = newItem.metadata?.customization_fingerprint;
  const existing = currentItems.find(
    item =>
      item.metadata?.offer_id === offerId &&
      (item.metadata?.customization_fingerprint ?? null) === (fingerprint ?? null)
  );

  const items = existing
    ? currentItems.map(item =>
        item === existing
          ? scaleLine(item, (item.quantity || 0) + (newItem.quantity || 0))
          : item
      )
    : [
        ...currentItems,
        { ...newItem, id: `optimistic:${offerId}:${fingerprint ?? ""}` },
      ];

  return withItems(cart, items, currencyCode);
}

export function CartProvider({ cartPromise, children }: CartProviderProps) {
  const [seed, setSeed] = useState(cartPromise);
  // undefined = no mutation yet: read the streamed seed, which a revalidated layout replaces.
  const [confirmedCart, setConfirmedCart] = useState<Cart | null | undefined>(undefined);

  if (seed !== cartPromise) {
    setSeed(cartPromise);
    setConfirmedCart(undefined);
  }

  const [optimisticCart, applyOptimistic] = useOptimistic<
    Cart | null | undefined,
    OptimisticCartAction
  >(confirmedCart, (cart, action) =>
    cart === undefined ? cart : applyOptimisticAction(cart, action)
  );

  const [pendingKeys, markPending] = useOptimistic<string[], string>([], (keys, key) => [
    ...keys,
    key
  ]);

  const [isAddingItem, startAdding] = useTransition();
  const [isUpdatingItem, startUpdating] = useTransition();
  const [isRemovingItem, startRemoving] = useTransition();

  const transitions = { add: startAdding, remove: startRemoving, update: startUpdating };

  const mutate = (
    seededCart: Cart | null,
    optimisticAction: OptimisticCartAction,
    pendingKey: string,
    mutation: () => Promise<Cart | null | undefined>
  ) => {
    if (confirmedCart === undefined) {
      setConfirmedCart(seededCart);
    }

    const start = transitions[optimisticAction.type];

    return new Promise<void>((resolve, reject) => {
      start(async () => {
        applyOptimistic(optimisticAction);
        markPending(pendingKey);

        try {
          const result = await mutation();
          const cart = result === undefined ? await retrieveCart() : result;
          setConfirmedCart(cart);
          resolve();
        } catch (error) {
          const cart = await retrieveCart().catch(() => null);
          setConfirmedCart(cart);
          reject(error);
        }
      });
    });
  };

  const auth = useAuthContext();
  const router = useRouter();

  const addToCart: CartContextValue['addToCart'] = async (
    seededCart,
    { offerId, optimisticItem, quantity, countryCode, metadata, buyNow }
  ) => {
    if (auth && !(await auth.ensureLoggedIn())) {
      auth.requireLogin({
        kind: 'cart',
        offerId,
        quantity,
        countryCode,
        metadata,
        optimisticItem,
        buyNow,
      });
      return false;
    }
    await mutate(
      seededCart,
      {
        currencyCode: optimisticItem?.currencyCode || seededCart?.currency_code || '',
        item: optimisticItem?.item,
        type: 'add'
      },
      getOfferPendingKey(offerId, metadata?.customization_fingerprint as string | undefined),
      async () => {
        const result = await apiAddToCart({
          countryCode,
          offerId,
          quantity,
          metadata,
        });
        if (!result.ok) {
          throw new Error(result.error);
        }
        return result.cart ?? retrieveCart();
      }
    );
    return true;
  };

  const updateCartItem: CartContextValue['updateCartItem'] = (seededCart, lineId, quantity) =>
    mutate(seededCart, { lineId, quantity, type: 'update' }, lineId, () =>
      apiUpdateLineItem({ lineId, quantity })
    );

  const removeCartItem: CartContextValue['removeCartItem'] = (seededCart, lineId) =>
    mutate(seededCart, { lineId, type: 'remove' }, lineId, () => apiDeleteLineItem(lineId));

  // Replay a cart/Buy-Now intent that was gated behind the login popup and
  // survived the post-login reload in sessionStorage.
  const seedRef = useRef(seed);
  seedRef.current = seed;
  const addToCartRef = useRef(addToCart);
  addToCartRef.current = addToCart;

  useEffect(() => {
    const handler = (event: Event) => {
      const intent = (event as CustomEvent<PendingIntent>).detail;
      if (!intent || intent.kind !== 'cart') return;
      void (async () => {
        const seededCart = (await seedRef.current) ?? null;
        const added = await addToCartRef.current(seededCart, {
          offerId: intent.offerId,
          quantity: intent.quantity,
          countryCode: intent.countryCode,
          metadata: intent.metadata,
          optimisticItem: intent.optimisticItem,
        }).catch(() => false);
        if (!added) return;
        if (intent.buyNow) {
          router.push(`/${intent.countryCode}/checkout`);
        } else {
          toast.success({ title: 'Added to cart' });
        }
      })();
    };
    window.addEventListener(RESUME_INTENT_EVENT, handler);
    return () => window.removeEventListener(RESUME_INTENT_EVENT, handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <CartContext.Provider
      value={{
        addToCart,
        cartPromise: seed,
        isAddingItem,
        isRemovingItem,
        isUpdatingItem,
        optimisticCart,
        pendingKeys,
        removeCartItem,
        updateCartItem
      }}
    >
      <CartDrawerProvider>{children}</CartDrawerProvider>
    </CartContext.Provider>
  );
}
