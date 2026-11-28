import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"

import {
  PANEL_TOKEN_TTL_SECONDS,
  resolvePanelSessionIdentity,
} from "../../../mcp/auth"
import { listToolsForActor } from "../../../mcp/tools"
import { getMcpResourceUrl } from "../../../mcp/url"

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const sellerId = req.get("x-seller-id")

  let identity
  try {
    identity = await resolvePanelSessionIdentity(
      req.scope,
      req.headers.authorization,
      sellerId
    )
  } catch (error) {
    res.status(401).json({ error: (error as Error).message })
    return
  }

  res.json({
    token: identity.token,
    expires_in: PANEL_TOKEN_TTL_SECONDS,
    endpoint: getMcpResourceUrl(),
    actor_type: identity.actorType,
    seller_id: identity.sellerId ?? null,
    tools: listToolsForActor(identity.actorType),
  })
}
