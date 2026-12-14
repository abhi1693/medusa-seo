import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import type SeoService from "../../../modules/seo/service"
export async function POST(
  req: MedusaRequest<{ keys: string[] }>,
  res: MedusaResponse
) {
  const seo = req.scope.resolve<SeoService>("seo")
  res.setHeader("Cache-Control", "private, no-store")
  if (!seo.accepts(req.get("x-seo-token") || "")) return res.sendStatus(403)
  const keys = req.body?.keys
  if (
    !Array.isArray(keys) ||
    !keys.length ||
    keys.length > 100 ||
    keys.some((k) => typeof k !== "string" || !/^\w+:[-\w.]{1,160}$/.test(k))
  )
    return res.sendStatus(400)
  const rows = await seo.latest(keys)
  return res.json({
    entries: Object.fromEntries(rows.map(({ key, fields }) => [key, fields])),
  })
}
