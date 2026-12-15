import { defineMiddlewares } from "@medusajs/medusa";

import { mcpMiddlewares } from "./mcp/middlewares";
import { storeCustomerCartMiddlewares } from "./store/customers/me/cart/middlewares";
import { storeWishlistMiddlewares } from "./store/wishlist/middlewares";

export default defineMiddlewares({
    routes: [...storeWishlistMiddlewares, ...storeCustomerCartMiddlewares, ...mcpMiddlewares],
});
