import jwt from "jsonwebtoken"
import { describe, expect, test } from "vitest"

import { verifyPanelMcpToken } from "../auth"

const secret = "mcp-panel-test-secret"
process.env.JWT_SECRET = secret

describe("verifyPanelMcpToken", () => {
  test("resolves a panel-minted admin token", () => {
    const token = jwt.sign(
      {
        actor_id: "user_1",
        actor_type: "user",
        email: "admin@example.com",
        mcp_panel: true,
      },
      secret,
      { expiresIn: 3600 }
    )

    expect(verifyPanelMcpToken(token)).toMatchObject({
      actorId: "user_1",
      actorType: "user",
      email: "admin@example.com",
      scopes: ["products:read", "products:write", "admin:review"],
      token,
    })
  })

  test("resolves a panel-minted seller token with its seller id", () => {
    const token = jwt.sign(
      {
        actor_id: "mem_1",
        actor_type: "member",
        email: "seller@example.com",
        seller_id: "sel_1",
        mcp_panel: true,
      },
      secret,
      { expiresIn: 3600 }
    )

    expect(verifyPanelMcpToken(token)).toMatchObject({
      actorId: "mem_1",
      actorType: "member",
      sellerId: "sel_1",
      scopes: ["products:read", "products:write"],
    })
  })

  test("rejects tokens without the panel marker or with the wrong actor type", () => {
    const plain = jwt.sign(
      { actor_id: "user_1", actor_type: "user", email: "admin@example.com" },
      secret
    )
    const customer = jwt.sign(
      { actor_id: "cus_1", actor_type: "customer", email: "buyer@example.com", mcp_panel: true },
      secret
    )

    expect(verifyPanelMcpToken(plain)).toBeNull()
    expect(verifyPanelMcpToken(customer)).toBeNull()
  })

  test("rejects an expired panel token", () => {
    const token = jwt.sign(
      {
        actor_id: "user_1",
        actor_type: "user",
        email: "admin@example.com",
        mcp_panel: true,
      },
      secret,
      { expiresIn: -10 }
    )

    expect(verifyPanelMcpToken(token)).toBeNull()
  })
})
