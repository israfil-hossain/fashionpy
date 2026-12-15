export const storeOrderGroupFields = [
  "id",
  "display_id",
  "customer_id",
  "metadata",
  "seller_count",
  "total",
  "created_at",
  "updated_at",
  "orders.id",
  "orders.display_id",
  "orders.status",
  "orders.fulfillment_status",
  "orders.payment_status",
  "orders.currency_code",
  "orders.total",
  "orders.subtotal",
  "orders.item_total",
  "orders.shipping_total",
  "orders.tax_total",
  "orders.seller_id",
  // Subfields, not the bare relation: the graph returns only `id` for a bare
  // `orders.shipping_address`, which left the confirmation page and order
  // details with an empty delivery address (verified against production).
  "orders.shipping_address.id",
  "orders.shipping_address.first_name",
  "orders.shipping_address.last_name",
  "orders.shipping_address.address_1",
  "orders.shipping_address.address_2",
  "orders.shipping_address.company",
  "orders.shipping_address.postal_code",
  "orders.shipping_address.city",
  "orders.shipping_address.province",
  "orders.shipping_address.country_code",
  "orders.shipping_address.phone",
  "orders.seller.id",
  "orders.seller.name",
  "orders.seller.handle",
  "orders.seller.logo",
  "orders.items.id",
  "orders.items.title",
  "orders.items.subtitle",
  "orders.items.thumbnail",
  "orders.items.product_title",
  "orders.items.product_handle",
  "orders.items.variant_title",
  "orders.items.quantity",
  "orders.items.unit_price",
  "orders.items.total",
  "orders.items.variant_id",
]

// Relations a caller may expand wholesale (`*orders`, `*orders.items`). Allowed
// but not defaulted, so the response keeps the curated shape above unless it is
// asked for the whole relation. `orders.seller` is deliberately absent: the
// curated seller fields above are the public ones, and a wildcard would also
// resolve the seller's payment and professional details.
// `orders.shipping_address` stays allowed for existing callers that request
// it explicitly (it resolves to the address id only; the defaults above
// carry the actionable subfields).
const storeOrderGroupExpandableRelations = [
  "orders",
  "orders.items",
  "orders.shipping_address",
]

const storeOrderGroupAllowedFields = [
  ...storeOrderGroupFields,
  ...storeOrderGroupExpandableRelations,
]

export const storeOrderGroupQueryConfig = {
  list: {
    defaults: storeOrderGroupFields,
    allowed: storeOrderGroupAllowedFields,
    isList: true,
  },
  retrieve: {
    defaults: storeOrderGroupFields,
    allowed: storeOrderGroupAllowedFields,
    isList: false,
  },
}
