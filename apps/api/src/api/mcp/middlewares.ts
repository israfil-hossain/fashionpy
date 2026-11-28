import { vendorCorsMiddleware } from "@mercurjs/core/api/utils/vendor-cors-middleware"
import type { MiddlewareRoute } from "@medusajs/medusa"

export const mcpMiddlewares: MiddlewareRoute[] = [
  {
    method: ["GET", "POST", "OPTIONS"],
    matcher: "/mcp",
    middlewares: [vendorCorsMiddleware],
  },
  {
    method: ["GET", "POST", "OPTIONS"],
    matcher: "/mcp/token",
    middlewares: [vendorCorsMiddleware],
  },
]
