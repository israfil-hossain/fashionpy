import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";

/**
 * The authenticated customer's latest open cart (newest first), used by the
 * storefront to restore a saved cart on a new device / after cookie expiry
 * and to merge a guest cart into it at sign-in. Returns `{ cart: null }`
 * when the customer has no incomplete cart.
 */
export const GET = async (req: AuthenticatedMedusaRequest, res: MedusaResponse) => {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);

  const { data } = await query.graph({
    entity: "cart",
    fields: [
      "id",
      "customer_id",
      "completed_at",
      "region_id",
      "sales_channel_id",
      "created_at",
      "items.id",
      "items.quantity",
      "items.metadata",
    ],
    filters: {
      customer_id: req.auth_context.actor_id,
      completed_at: null,
    },
    pagination: {
      take: 1,
      order: { created_at: "DESC" },
    },
  });

  res.json({ cart: data?.[0] ?? null });
};
