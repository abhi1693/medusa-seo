export const choices = {
  suffix: ["inherit", "include", "exclude"],
  index: ["inherit", "index", "noindex"],
  follow: ["inherit", "follow", "nofollow"],
  sitemap: ["inherit", "exclude"],
  imagePreview: ["inherit", "none", "standard", "large"],
  imageIndex: ["inherit", "noimageindex"],
  card: ["inherit", "summary", "summary_large_image"],
  ogType: ["inherit", "website", "article"],
}
export const limits = {
  title: 250,
  description: 1000,
  keywords: 1200,
  canonical: 2048,
  ogTitle: 250,
  ogDescription: 1000,
  ogImage: 2048,
  ogAlt: 420,
  twitterTitle: 250,
  twitterDescription: 1000,
  twitterImage: 2048,
  twitterAlt: 420,
  maxSnippet: 6,
  maxVideoPreview: 6,
}
export type Fields = Partial<
  Record<keyof typeof limits | keyof typeof choices, string>
>
export const controls = [
  "canonical",
  "index",
  "follow",
  "sitemap",
  "imagePreview",
  "imageIndex",
  "maxSnippet",
  "maxVideoPreview",
] as const
export class Invalid extends Error {}
export function keywordList(text: string) {
  const seen = new Set<string>()
  const words: string[] = []
  for (const part of text.split(/[,\r\n]/)) {
    const word = part.trim()
    const key = word.toLowerCase()
    if (word && !seen.has(key)) {
      words.push(word)
      seen.add(key)
    }
  }
  return words
}
export function validate(raw: unknown): Fields {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new Invalid("Expected SEO fields.")
  const fields: Fields = {}
  for (const [name, value] of Object.entries(raw)) {
    if (
      typeof value !== "string" ||
      (!Object.hasOwn(choices, name) && !Object.hasOwn(limits, name))
    )
      throw new Invalid("Unknown field or invalid value.")
    const text =
      name === "keywords" ? keywordList(value).join(", ") : value.trim()
    if (!text) continue
    if (Object.hasOwn(choices, name)) {
      if (!choices[name as keyof typeof choices].includes(text))
        throw new Invalid("Invalid " + name)
      if (text === "inherit") continue
    } else if (
      text.length > limits[name as keyof typeof limits] ||
      /[<>\x00-\x1f]/.test(text)
    )
      throw new Invalid("Invalid or oversized " + name)
    if (
      ["maxSnippet", "maxVideoPreview"].includes(name) &&
      !/^(-1|0|[1-9]\d*)$/.test(text)
    )
      throw new Invalid("Use -1, 0 or a positive limit.")
    if (["ogImage", "twitterImage", "canonical"].includes(name)) {
      try {
        const url = new URL(text, "https://example.invalid")
        if (
          url.username ||
          url.password ||
          url.hash ||
          url.protocol !== "https:" ||
          text.includes("\\") ||
          /\s/.test(text) ||
          (name === "canonical"
            ? !/^\/(?!\/)/.test(text)
            : !text.startsWith("https://"))
        )
          throw Error()
      } catch {
        throw new Invalid(
          name === "canonical"
            ? "Use a site-relative path starting with /."
            : "Use an HTTPS image URL."
        )
      }
    }
    fields[name as keyof Fields] = text
  }
  return fields
}
export type Target = {
  key: string
  label: string
  path?: string
  summary?: string
}
export type Revision = {
  key: string
  version: number
  published: boolean
  fields: Fields
  actor: string
  created_at: string
}
export const catalog = {
  product: ["title", "/products/"],
  product_category: ["name", "/categories/"],
  product_collection: ["title", "/collections/"],
  product_type: ["value", ""],
  product_tag: ["value", ""],
} as const
