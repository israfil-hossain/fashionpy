'use server';

import { HttpTypes } from '@medusajs/types';
import { revalidatePath, revalidateTag } from 'next/cache';
import { redirect } from 'next/navigation';

import {
  isValidCheckoutPhone,
  normalizeBangladeshPhone
} from '@/lib/helpers/bangladesh-phone';
import medusaError from '@/lib/helpers/medusa-error';
import { parseVariantIdsFromError } from '@/lib/helpers/parse-variant-error';

import { sdk } from '../client';
import {
  getAuthHeaders,
  getCacheOptions,
  getCacheTag,
  getCartId,
  removeCartId,
  setCartId
} from './cookies';
import { fetchCustomerCart } from './cart-merge';
import { getRegion } from './regions';

const CART_FIELDS =
  '*items,*region, *items.product, *items.variant, *items.variant.options,' +
  '*items.thumbnail, *items.metadata, +items.total, *promotions, +shipping_methods.name, *items.offer, *items.offer.seller';

// getOrSetCart only needs enough of the cart to find the matching offer line
// and repair its region / sales channel. The full cart is returned by the
// line-item mutation, so avoid paying for the wide query twice per add.
const CART_LOOKUP_FIELDS =
  'id,region_id,sales_channel_id,completed_at,items.id,items.quantity,items.metadata';

export async function retrieveCart(cartId?: string, fields: string = CART_FIELDS) {
  const id = cartId || (await getCartId());

  if (!id) {
    return null;
  }

  const headers = {
    ...(await getAuthHeaders())
  };

  return await sdk.store.carts.$id
    .query({
      $id: id,
      fields,
      fetchOptions: { headers, cache: 'no-cache' }
    })
    .then(({ cart }) => cart)
    .catch(error => {
      console.error('Failed to retrieve cart', error);
      return null;
    });
}

const resolveDefaultSalesChannelId = async (
  headers: Record<string, string>
): Promise<string | undefined> => {
  try {
    const storeSettings = (
      sdk.store as unknown as {
        storeSettings: {
          query: (input: Record<string, unknown>) => Promise<{
            default_sales_channel_id?: string | null
          }>
        }
      }
    ).storeSettings
    const settings = await storeSettings.query({
      fetchOptions: { headers, cache: 'no-store' }
    })
    return settings?.default_sales_channel_id ?? undefined
  } catch {
    return undefined
  }
}

export async function getOrSetCart(countryCode: string) {
  const [region, cartResult] = await Promise.all([
    getRegion(countryCode),
    retrieveCart(undefined, CART_LOOKUP_FIELDS)
  ]);

  if (!region) {
    throw new Error(`Region not found for country code: ${countryCode}`);
  }

  let cart = cartResult;

  const headers = {
    ...(await getAuthHeaders())
  };

  // No usable cookie cart (first visit, expired cookie, new device, or the
  // cookie cart already completed): adopt the signed-in customer's saved
  // cart so their items come back instead of starting from an empty cart.
  if (!cart || cart.completed_at) {
    const accountCart = await fetchCustomerCart(headers);
    if (accountCart?.id) {
      cart = await retrieveCart(accountCart.id, CART_LOOKUP_FIELDS);
      if (cart) {
        await setCartId(cart.id);
      }
    }
  }

  const needsSalesChannelId = !cart || !cart.sales_channel_id;
  const salesChannelId = needsSalesChannelId
    ? await resolveDefaultSalesChannelId(headers)
    : undefined;

  if (!cart) {
    let cartResp;
    try {
      cartResp = await sdk.store.carts.mutate({
        region_id: region.id,
        ...(salesChannelId ? { sales_channel_id: salesChannelId } : {}),
        fetchOptions: { headers }
      });
    } catch (error) {
      if (!salesChannelId) {
        throw error;
      }
      cartResp = await sdk.store.carts.mutate({
        region_id: region.id,
        fetchOptions: { headers }
      });
    }
    cart = cartResp.cart;

    await setCartId(cart.id);

    const cartCacheTag = await getCacheTag('carts');
    revalidateTag(cartCacheTag, "max");
  }

  const needsSalesChannel =
    !!cart && !cart.sales_channel_id && !!salesChannelId
  if (cart && (cart.region_id !== region.id || needsSalesChannel)) {
    await sdk.store.carts.$id.mutate({
      $id: cart.id,
      region_id: region.id,
      ...(needsSalesChannel ? { sales_channel_id: salesChannelId } : {}),
      fetchOptions: { headers }
    });
    const cartCacheTag = await getCacheTag('carts');
    revalidateTag(cartCacheTag, "max");

    cart = {
      ...cart,
      region_id: region.id,
      ...(needsSalesChannel ? { sales_channel_id: salesChannelId } : {}),
    };
  }

  return cart;
}

export async function updateCart(data: HttpTypes.StoreUpdateCart) {
  const cartId = await getCartId();

  if (!cartId) {
    throw new Error('No existing cart found, please create one before updating');
  }

  const headers = {
    ...(await getAuthHeaders())
  };

  return await sdk.store.carts.$id
    .mutate({ $id: cartId, ...data, fetchOptions: { headers } })
    .then(async ({ cart }) => {
      const cartCacheTag = await getCacheTag('carts');
      await revalidateTag(cartCacheTag, "max");
      return cart;
    })
    .catch(medusaError);
}

const revalidateCartCache = async () => {
  const tag = await getCacheTag('carts');
  if (tag) {
    revalidateTag(tag, 'max');
  }
};

export async function addToCart({
  offerId,
  quantity,
  countryCode,
  metadata
}: {
  offerId: string;
  quantity: number;
  countryCode: string;
  metadata?: Record<string, unknown>;
}): Promise<{ ok: boolean; cart?: HttpTypes.StoreCart | null; error?: string }> {
  try {
    if (!offerId) {
      return { ok: false, error: 'Missing offer ID when adding to cart' };
    }

    // Login is required to buy: guests are gated in the UI, and the server
    // action refuses unauthenticated adds as a backstop.
    const authHeaders = await getAuthHeaders();
    if (!('authorization' in authHeaders)) {
      return { ok: false, error: 'Please log in to add items to your cart' };
    }

    const cart = await getOrSetCart(countryCode);

    if (!cart) {
      return { ok: false, error: 'Error retrieving or creating cart' };
    }

    const headers = {
      ...(await getAuthHeaders())
    };

    // Line items are offer-scoped: the same variant sold by two sellers are two
    // distinct offers and two distinct lines. Dedup by the offer stamped on
    // `metadata.offer_id` (requested by `retrieveCart`).
    const fingerprint = metadata?.customization_fingerprint;
    const currentItem = cart.items?.find(
      item =>
        item.metadata?.offer_id === offerId &&
        (item.metadata?.customization_fingerprint ?? null) === (fingerprint ?? null)
    );

    let freshCart: HttpTypes.StoreCart | null;

    if (currentItem) {
      // Medusa's built-in line update returns a cart without Mercur's offer
      // relations, so read the full cart back server-side on this path.
      await sdk.store.carts.$id.lineItems.$lineId
        .mutate({
          $id: cart.id,
          $lineId: currentItem.id,
          quantity: currentItem.quantity + quantity,
          fetchOptions: { headers }
        })
        .catch(medusaError);
      freshCart = await retrieveCart(cart.id);
    } else {
      const response = await (sdk.store.carts.$id.lineItems
        .mutate({
          $id: cart.id,
          offer_id: offerId,
          quantity,
          ...(metadata ? { metadata } : {}),
          fetchOptions: { headers }
        } as never) as unknown as Promise<{ cart: HttpTypes.StoreCart }>)
        .catch(medusaError);
      freshCart = response.cart;
    }

    await revalidateCartCache();
    return { ok: true, cart: freshCart };
  } catch (error) {
    console.error('[cart] addToCart failed:', error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Failed to add item to cart'
    };
  }
}

export async function updateLineItem({ lineId, quantity }: { lineId: string; quantity: number }) {
  if (!lineId) {
    throw new Error('Missing lineItem ID when updating line item');
  }

  const cartId = await getCartId();

  if (!cartId) {
    throw new Error('Missing cart ID when updating line item');
  }

  const headers = {
    ...(await getAuthHeaders())
  };

  const res = await sdk.store.carts.$id.lineItems.$lineId.mutate({
    $id: cartId,
    $lineId: lineId,
    quantity,
    fetchOptions: { headers }
  });

  const cartCacheTag = await getCacheTag('carts');
  await revalidateTag(cartCacheTag, "max");

  return retrieveCart(cartId);
}

export async function deleteLineItem(lineId: string) {
  if (!lineId) {
    throw new Error('Missing lineItem ID when deleting line item');
  }

  const cartId = await getCartId();

  if (!cartId) {
    throw new Error('Missing cart ID when deleting line item');
  }

  const headers = {
    ...(await getAuthHeaders())
  };

  await sdk.store.carts.$id.lineItems.$lineId
    .delete({ $id: cartId, $lineId: lineId, fetchOptions: { headers } })
    .then(async () => {
      const cartCacheTag = await getCacheTag('carts');
      await revalidateTag(cartCacheTag, "max");
    })
    .catch(medusaError);

  return retrieveCart(cartId);
}

export async function setShippingMethod({
  cartId,
  shippingMethodId
}: {
  cartId: string;
  shippingMethodId: string;
}) {
  const headers = {
    ...(await getAuthHeaders())
  };

  const res = await sdk.store.carts.$id.shippingMethods
    .mutate({ $id: cartId, option_id: shippingMethodId, fetchOptions: { headers } })
    .then(data => ({ ok: true, error: null, data }))
    .catch(error => ({ ok: false, error, data: null }));

  const cartCacheTag = await getCacheTag('carts');
  revalidateTag(cartCacheTag, "max");

  return res;
}

export async function initiatePaymentSession(
  cart: HttpTypes.StoreCart,
  data: {
    provider_id: string;
    context?: Record<string, unknown>;
  }
) {
  const headers = {
    ...(await getAuthHeaders())
  };

  try {
    let paymentCollection = cart.payment_collection;

    if (!paymentCollection) {
      const { payment_collection } = await sdk.store.paymentCollections.mutate({
        cart_id: cart.id,
        fetchOptions: { headers }
      });
      paymentCollection = payment_collection;
    }

    const resp = await sdk.store.paymentCollections.$id.paymentSessions.mutate({
      $id: paymentCollection.id,
      provider_id: data.provider_id,
      ...(data.context ? { context: data.context } : {}),
      fetchOptions: { headers }
    });

    const cartCacheTag = await getCacheTag('carts');
    revalidateTag(cartCacheTag, "max");

    return resp;
  } catch (error) {
    return medusaError(error);
  }
}

export async function applyPromotions(codes: string[]) {
  const cartId = await getCartId();

  if (!cartId) {
    return { success: false, error: "No existing cart found" }
  }

  const headers = {
    ...(await getAuthHeaders())
  };

  try {
    const { cart } = await sdk.store.carts.$id.mutate({
      $id: cartId,
      promo_codes: codes,
      fetchOptions: { headers }
    })
    const cartCacheTag = await getCacheTag("carts")
    revalidateTag(cartCacheTag, "max")
    // @ts-ignore
    const applied = cart.promotions?.some((promotion: any) =>
      codes.includes(promotion.code)
    )
    return { success: true, applied }
  } catch (error: any) {
    const errorMessage =
      error?.response?.data?.message ||
      error?.message ||
      "Failed to apply promotion code"
    return { success: false, error: errorMessage }
  }
}

export async function removeShippingMethod(shippingMethodId: string) {
  const cartId = await getCartId();

  if (!cartId) {
    throw new Error('No existing cart found');
  }

  const headers = {
    ...(await getAuthHeaders())
  };

  return ((sdk.store.carts.$id.shippingMethods as unknown as { delete: (i: never) => unknown })
    .delete({
      $id: cartId,
      shipping_method_ids: [shippingMethodId],
      fetchOptions: { headers }
    } as never) as unknown as Promise<{ cart: HttpTypes.StoreCart }>)
    .then(async () => {
      const cartCacheTag = await getCacheTag('carts');
      revalidateTag(cartCacheTag, "max");
    })
    .catch(medusaError);
}

export async function deletePromotionCode(promoId: string) {
  const cartId = await getCartId();

  if (!cartId) {
    throw new Error('No existing cart found');
  }

  const headers = {
    ...(await getAuthHeaders())
  };

  return ((sdk.store.carts.$id.promotions as unknown as { delete: (i: never) => unknown })
    .delete({
      $id: cartId,
      promo_codes: [promoId],
      fetchOptions: { headers }
    } as never) as unknown as Promise<{ cart: HttpTypes.StoreCart }>)
    .then(async () => {
      const cartCacheTag = await getCacheTag('carts');
      revalidateTag(cartCacheTag, "max");
    })
    .catch(medusaError);
}

const saveCheckoutAddress = async (formData: FormData) => {
  const headers = { ...(await getAuthHeaders()) };
  if (!('authorization' in headers)) {
    return;
  }

  const labelRaw = formData.get('address_name');
  const addressName =
    typeof labelRaw === 'string' && labelRaw.trim() ? labelRaw.trim() : 'Home';

  let metadata: Record<string, string> | undefined;
  const metadataRaw = formData.get('shipping_address.metadata');
  if (typeof metadataRaw === 'string' && metadataRaw) {
    try {
      metadata = JSON.parse(metadataRaw) as Record<string, string>;
    } catch {
      metadata = undefined;
    }
  }

  const payload = {
    address_name: addressName,
    first_name: formData.get('shipping_address.first_name'),
    last_name: formData.get('shipping_address.last_name'),
    address_1: formData.get('shipping_address.address_1'),
    address_2: '',
    company: formData.get('shipping_address.company'),
    postal_code: formData.get('shipping_address.postal_code'),
    city: formData.get('shipping_address.city'),
    country_code: formData.get('shipping_address.country_code'),
    province: formData.get('shipping_address.province'),
    phone: formData.get('shipping_address.phone'),
    ...(metadata ? { metadata } : {}),
  };

  const addressesRoute = (
    sdk.store.customers as unknown as {
      me: {
        addresses: {
          query: (input: Record<string, unknown>) => Promise<{
            customer_addresses?: Array<{ id: string; address_name?: string }>
          }>
          mutate: (input: Record<string, unknown>) => Promise<unknown>
          $addressId: {
            mutate: (input: Record<string, unknown>) => Promise<unknown>
          }
        }
      }
    }
  ).me.addresses;

  const { customer_addresses } = await addressesRoute.query({
    fields: 'id,address_name',
    limit: 100,
    fetchOptions: { headers, cache: 'no-store' }
  });

  const existing = customer_addresses?.find(
    address => address.address_name === addressName
  );

  if (existing) {
    await addressesRoute.$addressId.mutate({
      $addressId: existing.id,
      ...payload,
      fetchOptions: { headers }
    });
  } else {
    await addressesRoute.mutate({ ...payload, fetchOptions: { headers } });
  }
};

export async function setAddresses(
  currentState: string,
  formData: FormData
): Promise<string> {
  try {
    if (!formData) {
      throw new Error('No form data found when setting addresses');
    }
    const cartId = await getCartId();
    if (!cartId) {
      throw new Error('No existing cart found when setting addresses');
    }

    let metadata: Record<string, unknown> | undefined;
    const metadataRaw = formData.get('shipping_address.metadata');
    if (typeof metadataRaw === 'string' && metadataRaw) {
      try {
        metadata = JSON.parse(metadataRaw) as Record<string, unknown>;
      } catch {
        metadata = undefined;
      }
    }

    const countryCode =
      (formData.get('shipping_address.country_code') as string) || 'bd';

    const requireField = (name: string, label: string) => {
      const value = formData.get(name);
      return typeof value === 'string' && value.trim()
        ? null
        : `Please enter your ${label}.`;
    };

    const thana =
      metadata && typeof metadata.thana === 'string'
        ? metadata.thana.trim()
        : '';
    const missingLocation = !formData.get('shipping_address.province')
      ? 'Please select your division.'
      : !formData.get('shipping_address.city')
        ? 'Please select your district.'
        : !thana
          ? 'Please select your thana / upazila.'
          : null;
    if (missingLocation) {
      return missingLocation;
    }

    const missingBasic =
      requireField('shipping_address.first_name', 'full name') ||
      requireField('shipping_address.address_1', 'address');
    if (missingBasic) {
      return missingBasic;
    }

    const phoneRaw = formData.get('shipping_address.phone');
    const phone = typeof phoneRaw === 'string' ? phoneRaw.trim() : '';

    // Phone is the delivery/confirmation identity — an order cannot be
    // placed without a reachable number. Email is optional (phone-first
    // buyers); blank values must be null or Medusa's validators reject them.
    if (!isValidCheckoutPhone(phone, countryCode)) {
      return countryCode.toLowerCase() === 'bd'
        ? 'Please enter a valid mobile number (e.g. 01812345678).'
        : 'Please enter a valid phone number.';
    }

    const emailRaw = formData.get('email');
    const email =
      typeof emailRaw === 'string' && emailRaw.trim() ? emailRaw.trim() : null;
    const postalRaw = formData.get('shipping_address.postal_code');
    const postalCode =
      typeof postalRaw === 'string' && postalRaw.trim()
        ? postalRaw.trim()
        : null;

    const shippingAddress = {
      first_name: formData.get('shipping_address.first_name'),
      last_name: formData.get('shipping_address.last_name'),
      address_1: formData.get('shipping_address.address_1'),
      address_2: '',
      company: formData.get('shipping_address.company'),
      postal_code: postalCode,
      city: formData.get('shipping_address.city'),
      country_code: countryCode,
      province: formData.get('shipping_address.province'),
      phone: normalizeBangladeshPhone(phone) ?? phone,
      ...(metadata ? { metadata } : {}),
    };

    const data = {
      shipping_address: shippingAddress,
      billing_address: shippingAddress,
      email
    };

    await updateCart(data as never);
    await revalidatePath('/cart');

    if (formData.get('save_address')) {
      await saveCheckoutAddress(formData);
      await revalidateTag(await getCacheTag('customers'), 'max');
    }

    return 'success';
  } catch (error) {
    return error instanceof Error ? error.message : 'Failed to save address';
  }
}

export async function placeOrder(cartId?: string) {
  const id = cartId || (await getCartId());

  if (!id) {
    throw new Error('No existing cart found when placing an order');
  }

  const headers = {
    ...(await getAuthHeaders())
  };

  const res = await sdk.store.carts.$id.complete
    .mutate({ $id: id, fetchOptions: { headers } })
    .then(data => ({ ok: true, error: null, data: data as any }))
    .catch(error => ({ ok: false, error, data: null as any }));

  const cartCacheTag = await getCacheTag('carts');
  revalidateTag(cartCacheTag, "max");

  if (res.data?.order_group) {
    revalidatePath('/user/reviews');
    revalidatePath('/user/orders');
    await removeCartId();
    // The completed cart splits into one order group (many per-seller orders).
    // `order_group.id` is always present; `orders[0].id` is not (the complete
    // route omits `orders` from its fields). Logged-in shoppers land on the
    // order-group detail page; guests (SPEC-025 guest COD) land on the public
    // confirmation page keyed by the same order-group id.
    // Decide ownership from the completed group, not the JWT cookie: a cart
    // transferred from an earlier login keeps its customer after the session
    // cookie expires, and the guest confirmation fetch then 404s on the
    // customer-owned group ("Page not found" right after ordering). With a
    // customer on the group, send the buyer to My Orders — the proxy bounces
    // to login with the target preserved when there is no session.
    const groupCustomerId = (
      res.data.order_group as { customer_id?: string | null }
    )?.customer_id;
    const isLoggedIn =
      groupCustomerId !== undefined
        ? !!groupCustomerId
        : 'authorization' in headers;

    return {
      ok: true as const,
      error: null,
      orderGroupId: res.data.order_group.id as string,
      isLoggedIn
    };
  }

  return { ok: false as const, error: res.error };
}

export async function updateRegion(countryCode: string, currentPath: string) {
  const cartId = await getCartId();
  const region = await getRegion(countryCode);

  if (!region) {
    throw new Error(`Region not found for country code: ${countryCode}`);
  }

  if (cartId) {
    await updateCart({ region_id: region.id });
    const cartCacheTag = await getCacheTag('carts');
    revalidateTag(cartCacheTag, "max");
  }

  const regionCacheTag = await getCacheTag('regions');
  revalidateTag(regionCacheTag, "max");

  const productsCacheTag = await getCacheTag('products');
  revalidateTag(productsCacheTag, "max");

  redirect(`/${countryCode}${currentPath}`);
}

export async function updateRegionWithValidation(
  countryCode: string,
  currentPath: string
): Promise<{ removedItems: string[]; newPath: string }> {
  const cartId = await getCartId();
  const region = await getRegion(countryCode);

  if (!region) {
    throw new Error(`Region not found for country code: ${countryCode}`);
  }

  let removedItems: string[] = [];

  if (cartId) {
    const headers = {
      ...(await getAuthHeaders())
    };

    try {
      await updateCart({ region_id: region.id });
    } catch (error: any) {
      if (!error?.message?.includes('do not have a price')) {
        throw error;
      }

      const problematicVariantIds = parseVariantIdsFromError(error.message);

      if (!problematicVariantIds.length) {
        throw new Error('Failed to parse variant IDs from error');
      }

      try {
        const { cart } = await sdk.store.carts.$id.query({
          $id: cartId,
          fields: '*items',
          fetchOptions: { headers, cache: 'no-cache' }
        });

        for (const variantId of problematicVariantIds) {
          const item = cart?.items?.find(item => item.variant_id === variantId);
          if (item) {
            try {
              await sdk.store.carts.$id.lineItems.$lineId.delete({
                $id: cart.id,
                $lineId: item.id,
                fetchOptions: { headers }
              });
              removedItems.push(item.product_title || 'Unknown product');
            } catch (deleteError) {
              // ignore individual delete failures and continue removing the rest
            }
          }
        }

        if (removedItems.length > 0) {
          await updateCart({ region_id: region.id });
        }
      } catch (fetchError) {
        throw new Error('Failed to handle incompatible cart items');
      }
    }

    const cartCacheTag = await getCacheTag('carts');
    revalidateTag(cartCacheTag, "max");
  }

  const regionCacheTag = await getCacheTag('regions');
  revalidateTag(regionCacheTag, "max");

  const productsCacheTag = await getCacheTag('products');
  revalidateTag(productsCacheTag, "max");

  return {
    removedItems,
    newPath: `/${countryCode}${currentPath}`
  };
}

export async function listCartOptions() {
  const cartId = await getCartId();
  const headers = {
    ...(await getAuthHeaders())
  };
  const next = {
    ...(await getCacheOptions('shippingOptions'))
  };

  return await (sdk.store.shippingOptions.query({
    cart_id: cartId,
    fetchOptions: { headers, next, cache: 'force-cache' }
  } as never) as unknown as Promise<{
    shipping_options: HttpTypes.StoreCartShippingOption[];
  }>);
}
