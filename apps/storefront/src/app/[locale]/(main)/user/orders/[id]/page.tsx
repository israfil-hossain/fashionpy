import { Suspense } from "react"
import { RouteFallback } from "@/components/molecules/RouteFallback/RouteFallback"
import { UserSidebar } from '@/components/molecules/UserSidebar/UserSidebar';
import { retrieveCustomer } from "@/lib/data/customer"
import { Button } from '@/components/atoms/Button/Button';
import LocalizedClientLink from "@/components/molecules/LocalizedLink/LocalizedLink"
import { ArrowLeftIcon } from "@/icons"
import { notFound, redirect } from "next/navigation"
import { formatCalendarDate } from "@/lib/helpers/date"
import { retrieveOrderGroup } from "@/lib/data/orders"
import { OrderDetailsSection } from "@/components/sections/OrderDetailsSection/OrderDetailsSection"

export default function UserPage(props: {
  params: Promise<{ id: string }>
}) {
  return (
    <Suspense fallback={<RouteFallback />}>
      <UserPageContent {...props} />
    </Suspense>
  )
}

async function UserPageContent({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  const [user, orderGroupResult] = await Promise.all([
    retrieveCustomer(),
    retrieveOrderGroup(id).catch(() => null)
  ])

  if (!user) return redirect("/login")
  if (!orderGroupResult) return notFound()

  const orderGroup = orderGroupResult as any

  return (
    <main className="container">
      <div className="grid grid-cols-1 md:grid-cols-4 mt-6 gap-5 md:gap-8">
        <UserSidebar />
        <div className="md:col-span-3">
          <LocalizedClientLink href="/user/orders">
            <Button
              variant="tonal"
              className="label-md text-action-on-secondary uppercase flex items-center gap-2"
            >
              <ArrowLeftIcon className="size-4" />
              All orders
            </Button>
          </LocalizedClientLink>
          <div className="sm:flex items-center justify-between">
            <h1 className="heading-md uppercase my-8">
              Order set #{orderGroup.display_id}
            </h1>
            <p className="label-md text-secondary">
              Order date:{" "}
              <span className="text-primary">
                {formatCalendarDate(orderGroup.created_at, "yyyy-MM-dd")}
              </span>
            </p>
          </div>
          <OrderDetailsSection orderGroup={orderGroup} />
        </div>
      </div>
    </main>
  )
}
