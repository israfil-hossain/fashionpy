import 'server-only';

import { sdk } from '../client';
import { getCartId } from './cookies';

const BACKEND_URL = process.env.MEDUSA_BACKEND_URL || 'http://localhost:9000';
const PUBLISHABLE_API_KEY = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY;

const LOOKUP_FIELDS =
  'id,customer_id,completed_at,region_id,sales_channel_id,created_at,items.id,items.quantity,items.metadata';

type CartLookup = {
  id: string;
  customer_id?: string | null;
  completed_at?: string | null;
  region_id?: string;
  sales_channel_id?: string | null;
  items?: Array<{
    id: string;
    quantity: number;
    metadata?: Record<string, unknown> | null;
  }> | null;
};

type AuthHeaders = { authorization: string } | {};

/**
 * The signed-in customer's latest open cart, via `GET /store/customers/me/cart`
 * (custom route in apps/api). Returns null when unauthenticated or on any
 * failure — callers fall back to cookie-only behaviour.
 */
export const fetchCustomerCart = async (
  headers: AuthHeaders
): Promise<CartLookup | null> => {
  if (!('authorization' in headers) || !headers.authorization) return null;

  try {
    const response = await fetch(`${BACKEND_URL}/store/customers/me/cart`, {
      headers: {
        authorization: headers.authorization,
        'x-publishable-api-key': PUBLISHABLE_API_KEY as string,
      },
      cache: 'no-cache',
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { cart?: CartLookup | null };
    return data?.cart ?? null;
  } catch {
    return null;
  }
};

const fetchCartById = async (
  cartId: string,
  headers: AuthHeaders
): Promise<CartLookup | null> => {
  try {
    const { cart } = (await sdk.store.carts.$id.query({
      $id: cartId,
      fields: LOOKUP_FIELDS,
      fetchOptions: { headers, cache: 'no-cache' },
    } as never)) as unknown as { cart: CartLookup };
    return cart ?? null;
  } catch {
    return null;
  }
};

/**
 * Links the guest cart from the cookie to the signed-in customer, merging
 * line items into the customer's existing open cart when both exist (same
 * offer + fingerprint sums quantities, mirroring the add-to-cart dedupe).
 * Returns the cart id the browser should point at afterwards, or null when
 * there was nothing to link or adopt. Per-item merge failures are logged
 * and skipped — a partial merge beats failing the whole sign-in.
 */
export const mergeGuestCartOnLogin = async ({
  headers,
  guestCartId,
}: {
  headers: AuthHeaders;
  guestCartId?: string | null;
}): Promise<string | null> => {
  const customerCart = await fetchCustomerCart(headers);
  const guestId = guestCartId ?? (await getCartId());

  if (!guestId) {
    return customerCart?.id ?? null;
  }

  const guestCart = await fetchCartById(guestId, headers);
  if (!guestCart || guestCart.completed_at) {
    return customerCart?.id ?? null;
  }

  if (!customerCart || customerCart.id === guestCart.id) {
    await sdk.store.carts.$id.customer.mutate({
      $id: guestCart.id,
      fetchOptions: { headers },
    });
    return guestCart.id;
  }

  for (const item of guestCart.items ?? []) {
    const offerId = item.metadata?.offer_id as string | undefined;
    if (!offerId) continue;
    const fingerprint = (item.metadata?.customization_fingerprint ?? null) as
      | string
      | null;

    try {
      const existing = (customerCart.items ?? []).find(
        candidate =>
          candidate.metadata?.offer_id === offerId &&
          (candidate.metadata?.customization_fingerprint ?? null) === fingerprint
      );

      if (existing) {
        await sdk.store.carts.$id.lineItems.$lineId.mutate({
          $id: customerCart.id,
          $lineId: existing.id,
          quantity: (existing.quantity || 0) + item.quantity,
          fetchOptions: { headers },
        });
        existing.quantity = (existing.quantity || 0) + item.quantity;
      } else {
        await (sdk.store.carts.$id.lineItems.mutate({
          $id: customerCart.id,
          offer_id: offerId,
          quantity: item.quantity,
          ...(item.metadata ? { metadata: item.metadata } : {}),
          fetchOptions: { headers },
        } as never) as unknown as Promise<unknown>);
      }
    } catch (error) {
      console.error(
        `[cart] merge failed for offer ${offerId} into cart ${customerCart.id}:`,
        error
      );
    }
  }

  return customerCart.id;
};
