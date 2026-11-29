import { describe, expect, test } from "vitest"

import {
  DEFAULT_SOCIAL_LINKS,
  normalizeSocialLinks,
} from "../social-links"

describe("normalizeSocialLinks", () => {
  test("falls back to the shipped links when nothing was saved", () => {
    expect(normalizeSocialLinks(null)).toEqual(DEFAULT_SOCIAL_LINKS)
    expect(normalizeSocialLinks(undefined)).toEqual(DEFAULT_SOCIAL_LINKS)
    expect(normalizeSocialLinks({})).toEqual(DEFAULT_SOCIAL_LINKS)
  })

  test("keeps saved links with a known icon and a usable URL", () => {
    const saved = [
      { id: "a", icon: "linkedin", label: "LinkedIn", url: "https://linkedin.com/company/mercur" },
      { id: "b", icon: "whatsapp", label: "Chat", url: "https://wa.me/8801805101868" },
    ]
    expect(normalizeSocialLinks(saved)).toEqual(saved)
  })

  test("drops invalid icons, URLs and duplicates", () => {
    const result = normalizeSocialLinks([
      { icon: "unknown", label: "Nope", url: "https://example.com" },
      { icon: "x", label: "Empty", url: "" },
      { icon: "x", label: "Bad URL", url: "javascript:alert(1)" },
      { icon: "x", label: "X", url: "https://x.com/mercur" },
      { id: "x", icon: "x", label: "Duplicate", url: "https://x.com/other" },
    ])
    expect(result).toEqual([
      { id: "x", label: "X", url: "https://x.com/mercur", icon: "x" },
    ])
  })

  test("an explicitly empty list hides all links", () => {
    expect(normalizeSocialLinks([])).toEqual([])
  })
})
