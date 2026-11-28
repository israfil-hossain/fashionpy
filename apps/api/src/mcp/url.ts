export const getMcpBaseUrl = () =>
  process.env.MCP_PUBLIC_URL ||
  process.env.MEDUSA_BACKEND_URL ||
  "http://localhost:9000"

export const getMcpResourceUrl = () =>
  `${getMcpBaseUrl().replace(/\/$/, "")}/mcp`
