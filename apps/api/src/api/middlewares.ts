import { defineMiddlewares } from "@medusajs/medusa";

import { mcpMiddlewares } from "./mcp/middlewares";
import { storeWishlistMiddlewares } from "./store/wishlist/middlewares";

export default defineMiddlewares({
    routes: [...storeWishlistMiddlewares, ...mcpMiddlewares],
});
