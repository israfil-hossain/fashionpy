import { Suspense } from 'react';

import { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';

import PaymentWrapper from '@/components/organisms/PaymentContainer/PaymentWrapper';
import { OnePageCheckout } from '@/components/sections/OnePageCheckout/OnePageCheckout';
import { retrieveCart } from '@/lib/data/cart';
import { retrieveCustomer } from '@/lib/data/customer';
import { listCartShippingMethods } from '@/lib/data/fulfillment';
import { listCartPaymentMethods } from '@/lib/data/payment';
import { getLoyaltySummary } from '@/lib/data/rewards';
import { ViewItemTracker } from '@/components/atoms/ViewItemTracker/ViewItemTracker';
import { buildAnalyticsItem } from '@/lib/analytics/track';

export const metadata: Metadata = {
  title: 'Checkout',
  description: 'My cart page - Checkout',
  robots: { index: false, follow: false }
};

const checkoutSteps = ['Shopping', 'Cart', 'Checkout'];

export default function CheckoutPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  return (
    <Suspense
      fallback={<div className="container flex items-center justify-center" data-testid="checkout-page-loading">Loading...</div>}
    >
      <CheckoutPageContent params={params} />
    </Suspense>
  );
}

async function CheckoutPageContent({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const [cart, customer] = await Promise.all([
    retrieveCart(),
    retrieveCustomer()
  ]);

  // Login is required to buy: guests are sent to sign in and returned to
  // checkout (their cart transfers to the account on login).
  if (!customer) {
    redirect(`/${locale}/login?redirect=${encodeURIComponent(`/${locale}/checkout`)}`);
  }

  if (!cart) {
    return notFound();
  }

  const [shippingMethods, paymentMethods, loyalty] = await Promise.all([
    listCartShippingMethods(cart.id, false),
    listCartPaymentMethods(cart.region?.id ?? ''),
    getLoyaltySummary().catch(() => ({ account: null, available_points: 0 }))
  ]);
  const { available_points } = loyalty;

  return (
    <PaymentWrapper cart={cart}>
      <ViewItemTracker
        event="begin_checkout"
        dedupeKey={`begin-checkout-${cart.id}`}
        params={{
          currency: (cart.currency_code || 'bdt').toUpperCase(),
          value: cart.total ?? 0,
          items: (cart.items ?? []).map((
            lineItem: {
              id?: string;
              product_id?: string | null;
              variant_id?: string | null;
              product_title?: string | null;
              title?: string | null;
              quantity?: number | null;
              total?: number | null;
              unit_price?: number | null;
            },
            index: number
          ) =>
            buildAnalyticsItem({
              id: lineItem.product_id || lineItem.variant_id || lineItem.id || 'item',
              name: lineItem.product_title || lineItem.title || 'Item',
              price: lineItem.unit_price ?? (lineItem.quantity ? (lineItem.total ?? 0) / lineItem.quantity : 0),
              quantity: lineItem.quantity ?? 1,
              index
            })
          )
        }}
      />
      <main className="container pb-10" data-testid="checkout-page">
        <div
          className="mb-6 mt-2 flex items-start justify-between"
          aria-label="Checkout progress"
          data-testid="checkout-steps"
        >
          {checkoutSteps.map((label, index) => (
            <div key={label} className={index < checkoutSteps.length - 1 ? 'flex flex-1 items-start' : 'flex items-start'}>
              <div className="flex flex-col items-center gap-1">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#e91e63] text-xs font-semibold text-white">
                  {index + 1}
                </span>
                <span className="text-[11px] text-gray-700">{label}</span>
              </div>
              {index < checkoutSteps.length - 1 && (
                <span className="mx-2 mt-3.5 h-1.5 flex-1 rounded-full bg-[#e91e63]" aria-hidden />
              )}
            </div>
          ))}
        </div>
        <OnePageCheckout
          cart={cart}
          customer={customer}
          availableShippingMethods={shippingMethods as any}
          availablePaymentMethods={paymentMethods}
          availablePoints={available_points}
        />
      </main>
    </PaymentWrapper>
  );
}
