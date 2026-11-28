import { describe, expect, test } from "vitest"

import type { McpIdentity } from "../auth"
import {
  listToolsForActor,
  MCP_TOOL_CATALOG,
  registerAdminTools,
  registerCommonTools,
  registerSellerTools,
} from "../tools"

type Registration = { name: string; description: string }

const registrations = (
  register: (server: never, identity: McpIdentity) => void,
  actorType: "user" | "member"
): Registration[] => {
  const found: Registration[] = []
  const server = {
    registerTool: (name: string, config: { description: string }) => {
      found.push({ name, description: config.description })
    },
  }

  register(
    server as never,
    {
      actorId: "actor_1",
      actorType,
      email: "test@example.com",
      token: "token",
      scopes: ["products:read", "products:write", "admin:review"],
    } as McpIdentity
  )

  return found
}

describe("MCP tool catalog", () => {
  test("every catalog entry is registered with the same description", () => {
    const registered = [
      ...registrations(registerCommonTools, "user"),
      ...registrations(registerSellerTools, "member"),
      ...registrations(registerAdminTools, "user"),
    ]

    expect(registered.map((tool) => tool.name).sort()).toEqual(
      Object.keys(MCP_TOOL_CATALOG).sort()
    )

    for (const tool of registered) {
      expect(tool.description).toBe(
        MCP_TOOL_CATALOG[tool.name as keyof typeof MCP_TOOL_CATALOG].description
      )
    }
  })

  test("lists only the tools available to each role", () => {
    expect(listToolsForActor("user").map((tool) => tool.name)).toEqual([
      "whoami",
      "list_pending_products",
      "confirm_product",
      "reject_product",
    ])
    expect(listToolsForActor("member").map((tool) => tool.name)).toEqual([
      "whoami",
      "list_categories",
      "list_shipping_profiles",
      "list_stock_locations",
      "draft_product_from_source",
      "create_product",
      "update_product",
      "create_offer",
    ])
  })
})
