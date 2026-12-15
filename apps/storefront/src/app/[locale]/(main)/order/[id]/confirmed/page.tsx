import { Suspense } from "react"
import { RouteFallback } from "@/components/molecules/RouteFallback/RouteFallback"
import { OrderConfirmedSection } from "@/components/sections/OrderConfirmedSection/OrderConfirmedSection"
import { OrderGroupConfirmedSection } from "@/components/sections/OrderGroupConfirmedSection/OrderGroupConfirmedSection"
import { retrieveCustomer } from "@/lib/data/customer"
import { retrieveOrder, retrieveOrderGroup } from "@/lib/data/orders"
import { Metadata } from "next"
import { notFound, redirect } from "next/navigation"

import { ViewItemTracker } from "@/components/atoms/ViewItemTracker/ViewItemTracker"
import { buildAnalyticsItem } from "@/lib/analytics/track"

type Props = {
  params: Promise<{ id: string; locale?: string }>
}
export const metadata: Metadata = {
  title: "Order Confirmed",
  description: "You purchase was successful",
  robots: { index: false, follow: false }
}

type PurchasableLineItem = {
  product_id?: string | null
  variant_id?: string | null
  product_title?: string | null
  title?: string | null
  quantity?: number | null
  total?: number | string | null
  unit_price?: number | string | null
}

const toNumber = (value: number | string | null | undefined): number =>
  typeof value === "string" ? Number(value) || 0 : value ?? 0

export default function OrderConfirmedPage(props: Props) {
  return (
    <Suspense fallback={<RouteFallback />}>
      <OrderConfirmedPageContent {...props} />
    </Suspense>
  )
}

async function OrderConfirmedPageContent(props: Props) {
  const params = await props.params

  // Guest checkout (SPEC-025) lands here with the order-group id (`og_…`);
  // legacy single-order links (`order_…`) keep the original section.
  if (params.id.startsWith("og_")) {
    const orderGroup = (await retrieveOrderGroup(params.id).catch(
      () => null
    )) as Parameters<typeof OrderGroupConfirmedSection>[0]["orderGroup"] | null

    if (!orderGroup) {
      // A customer-owned group fetched without a session 404s by design
      // (ownership check in the API). Instead of a dead "Page not found"
      // right after ordering, send the buyer to log in — the login form
      // returns here via `redirect`, and the owner fetch then succeeds.
      // Logged-in visitors already sent credentials, so a failure for them
      // is a genuine miss.
      const customer = await retrieveCustomer().catch(() => null)
      if (!customer) {
        const locale = params.locale || "bd"
        redirect(
          `/${locale}/login?redirect=${encodeURIComponent(
            `/order/${params.id}/confirmed`
          )}`
        )
      }
      return notFound()
    }

    const customer = await retrieveCustomer().catch(() => null)

    const groupItems = (orderGroup.orders ?? []).flatMap((order) =>
      ((order.items ?? []) as PurchasableLineItem[]).map((lineItem) =>
        buildAnalyticsItem({
          id: lineItem.product_id || lineItem.variant_id || lineItem.title || "item",
          name: lineItem.product_title || lineItem.title || "Item",
          price: toNumber(lineItem.unit_price) || (lineItem.quantity ? toNumber(lineItem.total) / lineItem.quantity : 0),
          quantity: lineItem.quantity ?? 1
        })
      )
    )
    const groupCurrency =
      (orderGroup.orders?.[0]?.currency_code || "bdt").toUpperCase()
    const groupTotal = toNumber(orderGroup.total)

    return (
      <main className="container">
        <ViewItemTracker
          event="purchase"
          dedupeKey={`purchase-${orderGroup.id}`}
          params={{
            transaction_id: orderGroup.id,
            currency: groupCurrency,
            value: groupTotal,
            items: groupItems
          }}
        />
        <OrderGroupConfirmedSection
          orderGroup={orderGroup}
          isLoggedIn={!!customer}
        />
      </main>
    )
  }

  const order = await retrieveOrder(params.id).catch(() => null)

  if (!order) {
    return notFound()
  }

  const orderItems = ((order.items ?? []) as PurchasableLineItem[]).map(
    (lineItem) =>
      buildAnalyticsItem({
        id: lineItem.product_id || lineItem.variant_id || lineItem.title || "item",
        name: lineItem.product_title || lineItem.title || "Item",
        price: toNumber(lineItem.unit_price) || (lineItem.quantity ? toNumber(lineItem.total) / lineItem.quantity : 0),
        quantity: lineItem.quantity ?? 1
      })
  )

  return (
    <main className="container">
      <ViewItemTracker
        event="purchase"
        dedupeKey={`purchase-${order.id}`}
        params={{
          transaction_id: order.id,
          currency: (order.currency_code || "bdt").toUpperCase(),
          value: toNumber(order.total),
          items: orderItems
        }}
      />
      <OrderConfirmedSection order={order} />
    </main>
  )
}
