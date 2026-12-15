import { Suspense } from "react"
import { RouteFallback } from "@/components/molecules/RouteFallback/RouteFallback"
import { OrderConfirmedSection } from "@/components/sections/OrderConfirmedSection/OrderConfirmedSection"
import { OrderGroupConfirmedSection } from "@/components/sections/OrderGroupConfirmedSection/OrderGroupConfirmedSection"
import { retrieveCustomer } from "@/lib/data/customer"
import { retrieveOrder, retrieveOrderGroup } from "@/lib/data/orders"
import { Metadata } from "next"
import { notFound } from "next/navigation"

type Props = {
  params: Promise<{ id: string }>
}
export const metadata: Metadata = {
  title: "Order Confirmed",
  description: "You purchase was successful",
}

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
      return notFound()
    }

    const customer = await retrieveCustomer().catch(() => null)

    return (
      <main className="container">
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

  return (
    <main className="container">
      <OrderConfirmedSection order={order} />
    </main>
  )
}
