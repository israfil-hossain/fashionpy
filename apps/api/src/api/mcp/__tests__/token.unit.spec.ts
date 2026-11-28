import { beforeEach, describe, expect, test, vi } from "vitest"

import { resolvePanelSessionIdentity } from "../../../mcp/auth"
import { listToolsForActor } from "../../../mcp/tools"

vi.mock("../../../mcp/auth", () => ({
  PANEL_TOKEN_TTL_SECONDS: 3600,
  resolvePanelSessionIdentity: vi.fn(),
}))
vi.mock("../../../mcp/tools", () => ({
  listToolsForActor: vi.fn(() => [{ name: "whoami", description: "Who am I" }]),
}))
vi.mock("../../../mcp/url", () => ({
  getMcpResourceUrl: vi.fn(() => "https://api.example.com/mcp"),
}))

import { POST } from "../token/route"

type ResponseMock = {
  status: ReturnType<typeof vi.fn>
  json: ReturnType<typeof vi.fn>
}

const makeResponse = (): ResponseMock => {
  const response: ResponseMock = {
    status: vi.fn(),
    json: vi.fn(),
  }
  response.status.mockReturnValue(response)
  return response
}

const makeRequest = (sellerId?: string) => ({
  scope: { resolve: vi.fn() },
  headers: { authorization: "Bearer panel-token" },
  get: vi.fn((name: string) => (name === "x-seller-id" ? sellerId : undefined)),
})

const resolveMock = vi.mocked(resolvePanelSessionIdentity)
const listToolsMock = vi.mocked(listToolsForActor)

describe("POST /mcp/token", () => {
  beforeEach(() => {
    resolveMock.mockReset()
    listToolsMock.mockClear()
  })

  test("returns the panel token, endpoint and role tools", async () => {
    resolveMock.mockResolvedValue({
      actorId: "user_1",
      actorType: "user",
      email: "admin@example.com",
      token: "mcp-token",
      scopes: ["admin:review"],
    })

    const req = makeRequest()
    const res = makeResponse()
    await POST(req as never, res as never)

    expect(resolveMock).toHaveBeenCalledWith(req.scope, "Bearer panel-token", undefined)
    expect(listToolsMock).toHaveBeenCalledWith("user")
    expect(res.json).toHaveBeenCalledWith({
      token: "mcp-token",
      expires_in: 3600,
      endpoint: "https://api.example.com/mcp",
      actor_type: "user",
      seller_id: null,
      tools: [{ name: "whoami", description: "Who am I" }],
    })
  })

  test("passes the selected seller to the resolver", async () => {
    resolveMock.mockResolvedValue({
      actorId: "mem_1",
      actorType: "member",
      email: "seller@example.com",
      sellerId: "sel_1",
      token: "mcp-token",
      scopes: [],
    })

    const res = makeResponse()
    await POST(makeRequest("sel_1") as never, res as never)

    expect(resolveMock).toHaveBeenCalledWith(
      expect.anything(),
      "Bearer panel-token",
      "sel_1"
    )
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ actor_type: "member", seller_id: "sel_1" })
    )
  })

  test("rejects an invalid panel session", async () => {
    resolveMock.mockRejectedValue(new Error("Invalid or expired panel session"))

    const res = makeResponse()
    await POST(makeRequest() as never, res as never)

    expect(res.status).toHaveBeenCalledWith(401)
    expect(res.json).toHaveBeenCalledWith({
      error: "Invalid or expired panel session",
    })
  })
})
