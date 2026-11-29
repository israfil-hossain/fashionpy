export const SOCIAL_LINKS_METADATA_KEY = "social_links"

export const SOCIAL_ICON_IDS = [
  "facebook",
  "instagram",
  "tiktok",
  "youtube",
  "x",
  "whatsapp",
  "linkedin",
] as const

export type SocialIconId = (typeof SOCIAL_ICON_IDS)[number]

export const SOCIAL_ICON_OPTIONS: { value: SocialIconId; label: string }[] = [
  { value: "facebook", label: "Facebook" },
  { value: "instagram", label: "Instagram" },
  { value: "tiktok", label: "TikTok" },
  { value: "youtube", label: "YouTube" },
  { value: "x", label: "X (Twitter)" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "linkedin", label: "LinkedIn" },
]

export interface SocialLink {
  id: string
  label: string
  url: string
  icon: SocialIconId
}

export const DEFAULT_SOCIAL_LINKS: SocialLink[] = [
  { id: "facebook", label: "Facebook", url: "https://www.facebook.com", icon: "facebook" },
  { id: "instagram", label: "Instagram", url: "https://www.instagram.com", icon: "instagram" },
  { id: "tiktok", label: "TikTok", url: "https://www.tiktok.com", icon: "tiktok" },
  { id: "youtube", label: "YouTube", url: "https://www.youtube.com", icon: "youtube" },
  { id: "whatsapp", label: "WhatsApp", url: "https://wa.me/8801805101868", icon: "whatsapp" },
]

const isIconId = (value: unknown): value is SocialIconId =>
  typeof value === "string" && (SOCIAL_ICON_IDS as readonly string[]).includes(value)

const isUsableUrl = (value: string) =>
  /^(https?:\/\/|mailto:|tel:|\/)/i.test(value)

export const normalizeSocialLinks = (value: unknown): SocialLink[] => {
  if (value === null || value === undefined || !Array.isArray(value)) {
    return DEFAULT_SOCIAL_LINKS
  }

  const links: SocialLink[] = []
  const seen = new Set<string>()

  for (const entry of value) {
    if (!entry || typeof entry !== "object") {
      continue
    }

    const raw = entry as Record<string, unknown>
    if (!isIconId(raw.icon)) {
      continue
    }

    const label = typeof raw.label === "string" ? raw.label.trim() : ""
    const url = typeof raw.url === "string" ? raw.url.trim() : ""
    if (!label || !url || !isUsableUrl(url)) {
      continue
    }

    const id =
      typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : raw.icon
    if (seen.has(id)) {
      continue
    }
    seen.add(id)

    links.push({ id, label, url, icon: raw.icon })
  }

  return links
}
