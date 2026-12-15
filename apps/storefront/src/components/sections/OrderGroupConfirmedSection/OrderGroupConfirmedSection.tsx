import { Heading, Text } from "@medusajs/ui"

import { whatsappHref } from "@/data/support"
import { convertToLocale } from "@/lib/helpers/money"

type ConfirmedItem = {
  title?: string | null
  product_title?: string | null
  variant_title?: string | null
  quantity?: number | null
}

type ConfirmedAddress = {
  first_name?: string | null
  last_name?: string | null
  address_1?: string | null
  address_2?: string | null
  city?: string | null
  province?: string | null
  phone?: string | null
}

type ConfirmedOrder = {
  id: string
  display_id?: number | string | null
  currency_code?: string | null
  seller?: { name?: string | null } | null
  items?: ConfirmedItem[] | null
  shipping_address?: ConfirmedAddress | null
}

export type ConfirmedOrderGroup = {
  id: string
  display_id?: number | string | null
  total?: number | string | null
  created_at?: string | null
  orders?: ConfirmedOrder[] | null
}

/**
 * Public post-order confirmation for an order group (SPEC-025 guest COD):
 * order set number, amount payable at delivery, items, delivery address +
 * phone recap, and a WhatsApp confirmation deep link with the order context
 * prefilled. Logged-in buyers land on My Orders instead; this page is the
 * guest receipt.
 */
export const OrderGroupConfirmedSection = ({
  orderGroup,
  isLoggedIn = false,
}: {
  orderGroup: ConfirmedOrderGroup
  isLoggedIn?: boolean
}) => {
  const orders = orderGroup.orders ?? []
  const currencyCode = orders[0]?.currency_code || "bdt"
  const totalAmount =
    typeof orderGroup.total === "string"
      ? Number(orderGroup.total)
      : orderGroup.total ?? undefined
  const totalLabel =
    totalAmount !== undefined && Number.isFinite(totalAmount)
      ? convertToLocale({ amount: totalAmount, currency_code: currencyCode })
      : null
  const shippingAddress =
    orders.find((order) => order.shipping_address)?.shipping_address ?? null
  const recipientName = [
    shippingAddress?.first_name,
    shippingAddress?.last_name,
  ]
    .filter(Boolean)
    .join(" ")
  const addressLine = [
    shippingAddress?.address_1,
    shippingAddress?.address_2,
    shippingAddress?.city,
    shippingAddress?.province,
  ]
    .filter(Boolean)
    .join(", ")
  const itemLines = orders.flatMap((order) =>
    (order.items ?? []).map((item) => ({
      label:
        item.product_title ||
        item.title ||
        "Item",
      variant: item.variant_title || "",
      quantity: item.quantity ?? 1,
      sellerName: order.seller?.name || "",
    }))
  )

  const whatsappMessage = [
    `Hi! I just placed an order (Order set #${orderGroup.display_id}).`,
    totalLabel ? `Amount payable at delivery: ${totalLabel}` : "",
    itemLines.length
      ? `Items: ${itemLines
          .map(
            (line) =>
              `${line.label}${line.variant ? ` (${line.variant})` : ""} x${line.quantity}`
          )
          .join(", ")}`
      : "",
    shippingAddress?.phone ? `My phone: ${shippingAddress.phone}` : "",
    "Please confirm my order. Thank you!",
  ]
    .filter(Boolean)
    .join("\n")

  return (
    <div className="py-6" data-testid="order-group-confirmed">
      <div className="content-container flex flex-col justify-center items-center gap-y-10 max-w-4xl h-full w-full mx-auto">
        <div className="flex flex-col gap-6 max-w-4xl bg-white w-full py-10 px-4">
          <div className="text-center w-full">
            <Heading
              level="h1"
              className="flex flex-col gap-y-3 text-ui-fg-base text-3xl mb-4"
            >
              <span>Thank you! Your order is placed.</span>
            </Heading>
            <Text>
              Order set{" "}
              <span
                className="text-ui-fg-medium-plus font-semibold"
                data-testid="confirmed-order-set"
              >
                #{orderGroup.display_id}
              </span>
            </Text>
            {totalLabel && (
              <Text className="mt-2">
                Please keep{" "}
                <span
                  className="text-ui-fg-medium-plus font-semibold"
                  data-testid="confirmed-payable-total"
                >
                  {totalLabel}
                </span>{" "}
                ready — you pay in cash when your order arrives (Cash on
                Delivery).
              </Text>
            )}
          </div>

          {itemLines.length > 0 && (
            <div data-testid="confirmed-items">
              <Heading level="h2" className="text-xl mb-3">
                Your items
              </Heading>
              <ul className="flex flex-col gap-2">
                {itemLines.map((line, index) => (
                  <li
                    key={index}
                    className="flex items-center justify-between border-b pb-2"
                  >
                    <span>
                      {line.label}
                      {line.variant ? ` — ${line.variant}` : ""}
                      {line.sellerName ? (
                        <span className="text-secondary"> · {line.sellerName}</span>
                      ) : null}
                    </span>
                    <span>x{line.quantity}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {shippingAddress &&
            (recipientName || addressLine || shippingAddress.phone) && (
            <div data-testid="confirmed-delivery-address">
              <Heading level="h2" className="text-xl mb-3">
                Delivery to
              </Heading>
              {recipientName && <Text>{recipientName}</Text>}
              {addressLine && <Text>{addressLine}</Text>}
              {shippingAddress.phone && (
                <Text>Phone: {shippingAddress.phone}</Text>
              )}
              <Text className="mt-2 text-secondary">
                We may call or WhatsApp this number to confirm your order
                before dispatch.
              </Text>
            </div>
          )}

          <div className="flex flex-col items-center gap-3">
            <a
              href={whatsappHref(whatsappMessage)}
              target="_blank"
              rel="noreferrer"
              className="label-md flex items-center justify-center rounded-sm bg-[rgb(var(--brand-500))] px-6 py-3 text-white uppercase"
              data-testid="confirmed-whatsapp-button"
            >
              Confirm order on WhatsApp
            </a>
            {isLoggedIn && (
              <a
                href={`/user/orders/${orderGroup.id}`}
                className="label-md text-primary underline underline-offset-4"
                data-testid="confirmed-track-order-link"
              >
                Track your order
              </a>
            )}
            <Text className="text-secondary text-center">
              Ordered by mistake or wrong item? Message us on WhatsApp and we
              will fix it right away.
            </Text>
          </div>
        </div>
      </div>
    </div>
  )
}
