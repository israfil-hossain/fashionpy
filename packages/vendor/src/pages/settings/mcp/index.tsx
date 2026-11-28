import { useState } from "react"

import { Button, Container, Heading, Text, toast } from "@medusajs/ui"
import { useTranslation } from "react-i18next"

import { useMcpConnection, type McpConnection } from "../../../hooks/api/mcp"

const buildClientConfig = (connection: McpConnection) =>
  JSON.stringify(
    {
      mcpServers: {
        fashionpy: {
          type: "http",
          url: connection.endpoint,
          headers: {
            Authorization: `Bearer ${connection.token}`,
          },
        },
      },
    },
    null,
    2
  )

const McpPage = () => {
  const { t } = useTranslation()
  const { data, isLoading, isFetching, refetch } = useMcpConnection({
    retry: false,
  })
  const [showToken, setShowToken] = useState(false)

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(t("mcp.copied"))
    } catch {
      toast.error(t("mcp.copyFailed"))
    }
  }

  const token = data?.token ?? ""
  const redacted = `${token.slice(0, 8)}${"•".repeat(24)}`

  return (
    <Container className="divide-y p-0" data-testid="mcp-settings-page">
      <div className="flex items-center justify-between px-6 py-4">
        <Heading level="h2">{t("mcp.domain")}</Heading>
        <Button
          size="small"
          isLoading={isFetching}
          onClick={() => void refetch()}
          data-testid="mcp-refresh"
        >
          {t("mcp.refresh")}
        </Button>
      </div>
      <div className="flex flex-col gap-y-6 px-6 py-6">
        <Text size="small">{t("mcp.subtitle")}</Text>

        <div className="flex flex-col gap-y-2">
          <Text size="small" weight="plus">
            {t("mcp.endpoint")}
          </Text>
          <div className="flex items-center gap-x-2">
            <code className="flex-1 rounded bg-ui-bg-subtle px-2 py-1 text-xs">
              {data?.endpoint ?? "—"}
            </code>
            <Button
              size="small"
              variant="secondary"
              disabled={!data}
              onClick={() => void copy(data?.endpoint ?? "")}
              data-testid="mcp-copy-endpoint"
            >
              {t("mcp.copy")}
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-y-2">
          <Text size="small" weight="plus">
            {t("mcp.token")}
          </Text>
          <div className="flex items-center gap-x-2">
            <code className="flex-1 break-all rounded bg-ui-bg-subtle px-2 py-1 text-xs">
              {showToken ? token : token ? redacted : "—"}
            </code>
            <Button
              size="small"
              variant="secondary"
              disabled={!token}
              onClick={() => setShowToken((current) => !current)}
              data-testid="mcp-toggle-token"
            >
              {showToken ? t("mcp.hide") : t("mcp.show")}
            </Button>
            <Button
              size="small"
              variant="secondary"
              disabled={!token}
              onClick={() => void copy(token)}
              data-testid="mcp-copy-token"
            >
              {t("mcp.copy")}
            </Button>
          </div>
          <Text size="small" className="text-ui-fg-subtle">
            {data
              ? t("mcp.expires", { minutes: Math.round(data.expires_in / 60) })
              : t("mcp.tokenHint")}
          </Text>
        </div>

        <div className="flex flex-col gap-y-2">
          <Text size="small" weight="plus">
            {t("mcp.tools")}
          </Text>
          <ul className="flex flex-col gap-y-1" data-testid="mcp-tools">
            {(data?.tools ?? []).map((tool) => (
              <li key={tool.name} className="text-xs">
                <code>{tool.name}</code> — {tool.description}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col gap-y-2">
          <Text size="small" weight="plus">
            {t("mcp.clientConfig")}
          </Text>
          <pre
            className="overflow-x-auto rounded bg-ui-bg-subtle p-3 text-xs"
            data-testid="mcp-client-config"
          >
            {data ? buildClientConfig(data) : "—"}
          </pre>
          <Button
            size="small"
            variant="secondary"
            disabled={!data}
            onClick={() => void copy(data ? buildClientConfig(data) : "")}
            data-testid="mcp-copy-config"
          >
            {t("mcp.copyConfig")}
          </Button>
        </div>

        {isLoading && <Text size="small">{t("mcp.loading")}</Text>}
        {!isLoading && !data && <Text size="small">{t("mcp.error")}</Text>}
      </div>
    </Container>
  )
}

export const Component = McpPage
