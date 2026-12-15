import {
  authenticate,
  validateAndTransformQuery,
} from "@medusajs/framework/http"
import { MiddlewareRoute } from "@medusajs/medusa"

import { storeOrderGroupQueryConfig } from "./query-config"
import {
  StoreGetOrderGroupParams,
  StoreGetOrderGroupsParams,
} from "./validators"

export const storeOrderGroupsMiddlewares: MiddlewareRoute[] = [
  {
    method: ["GET"],
    matcher: "/store/order-groups",
    middlewares: [
      authenticate("customer", ["session", "bearer"]),
      validateAndTransformQuery(
        StoreGetOrderGroupsParams,
        storeOrderGroupQueryConfig.list
      ),
    ],
  },
  {
    method: ["GET"],
    matcher: "/store/order-groups/:id",
    middlewares: [
      // SPEC-025: guests retrieve their own (customer-less) group by id for
      // the confirmation page; ownership is enforced in the route handler.
      authenticate("customer", ["session", "bearer"], {
        allowUnauthenticated: true,
      }),
      validateAndTransformQuery(
        StoreGetOrderGroupParams,
        storeOrderGroupQueryConfig.retrieve
      ),
    ],
  },
]
