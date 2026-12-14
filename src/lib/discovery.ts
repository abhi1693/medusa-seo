// Shared by Admin, Medusa and server renderers. Keep this entry point free of
// framework, database, Node-only and merchant-specific imports.
import { Invalid, type Fields } from "./fields"

export const discoveryKey = "site:discovery"
export const sections = [
  "pages",
  "products",
  "categories",
  "collections",
  "policies",
] as const
export type Section = (typeof sections)[number]
export type Discovery = Partial<
  Record<"excluded" | "paths" | "bots" | "guide" | "summary", string>
>
export type Candidate = { section: Section; key: string; url: string }
export type GuideLink = Candidate & { label: string }
const lines = (text?: string) =>
  text
    ?.split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean) ?? []
const unique = (values: string[]) => [...new Set(values)]

export function validateDiscovery(input: unknown): Discovery {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new Invalid("Expected discovery settings.")
  const result: Discovery = {}
  for (const [key, raw] of Object.entries(input)) {
    if (
      !["excluded", "bots", "paths", "guide", "summary"].includes(key) ||
      typeof raw !== "string" ||
      raw.length > 8192
    )
      throw new Invalid("Invalid discovery field.")
    const text = raw.trim()
    if (!text) continue
    if (key === "excluded") {
      const excluded = unique(text.split(","))
      if (
        excluded.some((x) => !sections.includes(x as Section)) ||
        excluded.length === sections.length
      )
        throw new Invalid("Keep at least one valid sitemap section enabled.")
      result.excluded = excluded.join(",")
    } else if (key === "paths") {
      const paths = unique(lines(text))
      if (
        paths.some(
          (p) =>
            !/^\/[a-zA-Z0-9_-][a-zA-Z0-9._~/-]*$/.test(p) ||
            p.split("/").some((s) => s === "." || s === "..") ||
            ["/robots.txt", "/llms.txt", "/sitemap.xml"].some((x) =>
              x.startsWith(p)
            ) ||
            p.startsWith("/sitemap-")
        )
      )
        throw new Invalid(
          "Use one URL path prefix per line, such as /archive/. Wildcards and discovery files are protected."
        )
      result.paths = paths.join("\n")
    } else if (key === "bots") {
      const agents = lines(text)
      if (agents.some((x) => !/^[a-zA-Z][a-zA-Z0-9_-]{0,79}$/.test(x)))
        throw new Invalid(
          "Use one crawler name per line without spaces or wildcards."
        )
      result.bots = unique(agents).join("\n")
    } else if (key === "guide") {
      if (text !== "off") throw new Invalid("Invalid guide option.")
      result.guide = text
    } else {
      if (text.length > 500 || /[<>\x00-\x1f]/.test(text))
        throw new Invalid(
          "Use up to 500 characters of plain text for the summary."
        )
      result.summary = text
    }
  }
  return result
}
export function discoveryRobots(
  origin: string | null,
  privatePaths: string[],
  settings: Discovery = {}
) {
  if (!origin) return { rules: { userAgent: "*", disallow: "/" } }
  const base = {
    userAgent: "*",
    allow: "/",
    disallow: unique([...privatePaths, ...lines(settings.paths)]),
  }
  const bots = lines(settings.bots)
  return {
    rules: bots.length ? [base, { userAgent: bots, disallow: "/" }] : base,
    sitemap: origin + "/sitemap.xml",
  }
}

export function canonicalUrl(path: string | undefined, origin: string) {
  if (!path || !/^\/(?!\/)/.test(path)) return
  const url = URL.parse(path, origin)
  if (url?.origin === origin && !url.hash && !url.username && !url.password)
    return url.href
}

// Only consider URLs already authorized and enumerated by the storefront.
// No path from the settings or a canonical override can create a new URL.
export function eligible<T extends Candidate>(
  origin: string,
  candidates: T[],
  published: Record<string, Fields>,
  settings: Discovery,
  privatePaths: string[]
) {
  const excluded = new Set(settings.excluded?.split(","))
  const disallowed = [...privatePaths, ...lines(settings.paths)]
  const seen = new Set<string>()
  return candidates.filter(({ url, key, section }) => {
    const parsed = URL.parse(url)
    if (
      !parsed ||
      parsed.origin !== origin ||
      parsed.username ||
      parsed.password ||
      parsed.hash ||
      parsed.href !== url
    )
      throw Error("Invalid discovery URL")
    if (
      excluded.has(section) ||
      seen.has(url) ||
      disallowed.some((p) => parsed.pathname.startsWith(p))
    )
      return false
    const fields = published[key]
    if (fields?.index === "noindex" || fields?.sitemap === "exclude")
      return false
    const canonical = !parsed.search && canonicalUrl(fields?.canonical, origin)
    if (canonical && canonical !== url) return false
    seen.add(url)
    return true
  })
}

const namespace = "http://www.sitemaps.org/schemas/sitemap/0.9"
const maxBytes = 50 * 1024 * 1024
const maxCount = 50000
function wrapper(tag: string) {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>\n<' +
      tag +
      ' xmlns="' +
      namespace +
      '">\n',
    "</" + tag + ">\n",
  ]
}
function location(tag: string, url: string) {
  if (url.length >= 2048) throw Error("Sitemap URL is too long")
  const escaped = url
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;")
  return "<" + tag + "><loc>" + escaped + "</loc></" + tag + ">\n"
}
export function sitemapFiles(origin: string, entries: Candidate[]) {
  const [start, end] = wrapper("urlset")
  const [header, footer] = wrapper("sitemapindex")
  const files = new Map<string, string>()
  const index: string[] = []
  const encoder = new TextEncoder()
  for (const section of sections) {
    let part = 1
    let body: string[] = []
    let size = start.length + end.length
    function flush() {
      if (!body.length) return
      const slug = part === 1 ? section : section + "-" + part
      part++
      files.set(slug, start + body.join("") + end)
      index.push(location("sitemap", origin + "/sitemap-" + slug + ".xml"))
      body = []
      size = start.length + end.length
    }
    for (const item of entries) {
      if (item.section !== section) continue
      const row = location("url", item.url)
      const bytes = encoder.encode(row).length
      if (body.length >= maxCount || size + bytes > maxBytes) flush()
      body.push(row)
      size += bytes
    }
    flush()
  }
  const xml = header + index.join("") + footer
  if (index.length > maxCount || encoder.encode(xml).length > maxBytes)
    throw Error("Sitemap index limit exceeded")
  return { index: xml, files }
}

export function discoveryGuide(
  origin: string,
  settings: Discovery,
  content: {
    name: string
    summary: string
    paragraphs: string[]
    sections: { title: string; links: GuideLink[]; sitemap?: boolean }[]
  },
  published: Record<string, Fields>,
  privatePaths: string[]
) {
  if (settings.guide === "off") return null
  const text = [
    "# " + content.name,
    "> " + (settings.summary || content.summary),
    ...content.paragraphs,
  ]
  for (const group of content.sections) {
    const links = eligible(
      origin,
      group.links,
      published,
      settings,
      privatePaths
    ).map(({ label, url }) => "- [" + label + "](" + url + ")")
    if (group.sitemap)
      links.push("- [Sitemap of public pages](" + origin + "/sitemap.xml)")
    if (links.length) text.push("## " + group.title, links.join("\n"))
  }
  return text.join("\n\n") + "\n"
}
