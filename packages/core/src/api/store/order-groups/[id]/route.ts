import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils"
import { HttpTypes } from "@mercurjs/types"

export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<HttpTypes.StoreOrderGroupResponse>
) => {
  const customerId = req.auth_context?.actor_id

  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)

  // SPEC-025 guest checkout: a guest order group has no customer, so it can
  // never pass a customer filter — yet the buyer must reach their
  // confirmation page by the unguessable group id (the same trust model as
  // Medusa's public store order retrieval). Ownership is still enforced
  // after the fetch: guests only see guest groups, customers only their
  // own. The list route keeps its customer filter regardless.
  // `customer_id` is force-fetched for the ownership check (callers may
  // request custom fields without it) and stripped again if unrequested.
  const requestedFields = req.queryConfig.fields as string[]
  const fields = requestedFields.includes("customer_id")
    ? requestedFields
    : [...requestedFields, "customer_id"]

  const {
    data: [order_group],
  } = await query.graph({
    entity: "order_group",
    filters: {
      id: req.params.id,
    },
    fields,
  })

  const groupCustomerId = (order_group as { customer_id?: string } | undefined)
    ?.customer_id
  const notOwned = customerId
    ? groupCustomerId !== customerId
    : !!groupCustomerId

  if (!order_group || notOwned) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `Order group with id ${req.params.id} was not found`
    )
  }

  const responseGroup = requestedFields.includes("customer_id")
    ? order_group
    : (({ customer_id: _stripped, ...rest }) =>
        rest)(order_group as { customer_id?: string })

  res.json({ order_group: responseGroup })
}
