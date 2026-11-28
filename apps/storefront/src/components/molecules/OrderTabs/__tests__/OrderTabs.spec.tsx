import { beforeEach, describe, expect, test, vi } from "vitest"

const push = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  usePathname: () => "/bd/user/orders",
  useSearchParams: () => new URLSearchParams("page=2&tab=all"),
}))

vi.mock("@/lib/utils", () => ({
  cn: (...values: string[]) => values.filter(Boolean).join(" "),
}))

vi.mock("@/lib/helpers/order-tabs", async () =>
  import("../../../../lib/helpers/order-tabs")
)

import { matchesOrderTab, type OrderForTab, type OrderStageRecord } from "../../../../lib/helpers/order-tabs"
import { OrderTabs } from "../OrderTabs"

type TabButton = React.ReactElement<{
  "data-testid": string
  onClick: () => void
}>

const getButtons = (active: string): TabButton[] =>
  OrderTabs({ active }).props.children as unknown as TabButton[]

describe("OrderTabs", () => {
  beforeEach(() => push.mockClear())

  test("renders every order stage tab", () => {
    expect(getButtons("all").map((button) => button.props["data-testid"])).toEqual([
      "order-tab-all",
      "order-tab-pending",
      "order-tab-shipping",
      "order-tab-delivered",
      "order-tab-to_review",
      "order-tab-returned",
      "order-tab-exchanged",
      "order-tab-refunded",
      "order-tab-cancelled",
    ])
  })

  test("navigates through the router and clears pagination when a tab is selected", () => {
    const shipping = getButtons("all").find(
      (button) => button.props["data-testid"] === "order-tab-shipping"
    )

    shipping?.props.onClick()

    expect(push).toHaveBeenCalledWith("/bd/user/orders?tab=shipping", {
      scroll: false,
    })
  })
})

describe("matchesOrderTab", () => {
  const matches = (
    order: OrderForTab,
    stage?: OrderStageRecord | null
  ) =>
    (["all", "pending", "shipping", "delivered", "to_review", "returned", "exchanged", "refunded", "cancelled"] as const).filter(
      (tab) => matchesOrderTab(order, tab, stage)
    )

  test("places unpaid and unfulfilled orders in Pending", () => {
    expect(matches({ status: "pending", fulfillment_status: "not_fulfilled" })).toEqual(["all", "pending"])
  })

  test("places shipped orders in Shipping", () => {
    expect(matches({ fulfillment_status: "shipped" })).toEqual(["all", "shipping"])
  })

  test("places delivered orders in Delivered and To Review", () => {
    expect(matches({ fulfillment_status: "delivered" })).toEqual([
      "all",
      "delivered",
      "to_review",
    ])
  })

  test("separates returns, exchanges and refunds", () => {
    expect(matches({ payment_status: "paid" }, { order_id: "ord_1", type: "return" })).toEqual(["all", "returned"])
    expect(matches({ payment_status: "paid" }, { order_id: "ord_1", type: "exchange" })).toEqual(["all", "exchanged"])
    expect(matches({ payment_status: "refunded" })).toEqual(["all", "refunded"])
  })

  test("places cancelled orders only in Cancelled", () => {
    expect(matches({ status: "canceled", payment_status: "refunded" })).toEqual(["all", "cancelled"])
  })
})
