import type { ClientError } from "@mercurjs/client"
import { useQuery, UseQueryOptions } from "@tanstack/react-query"

import { fetchQuery } from "../../lib/client"

export type McpTool = {
  name: string
  description: string
}

export type McpConnection = {
  token: string
  expires_in: number
  endpoint: string
  actor_type: "user" | "member"
  seller_id: string | null
  tools: McpTool[]
}

const KEY = "mcp_connection" as const

export const useMcpConnection = (
  options?: Omit<
    UseQueryOptions<McpConnection, ClientError>,
    "queryKey" | "queryFn"
  >
) =>
  useQuery({
    queryKey: [KEY],
    queryFn: () =>
      fetchQuery("/mcp/token", { method: "POST" }) as Promise<McpConnection>,
    ...options,
  })
