import { authenticate, MiddlewareRoute } from "@medusajs/medusa";

export const storeCustomerCartMiddlewares: MiddlewareRoute[] = [
  {
    method: ["GET"],
    matcher: "/store/customers/me/cart",
    middlewares: [authenticate("customer", ["bearer", "session"])],
  },
];
