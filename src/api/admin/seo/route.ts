import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { discoveryKey } from "../../../lib/discovery"
import SeoService, { Conflict } from "../../../modules/seo/service"
import { Invalid } from "../../../lib/fields"

function failure(error: unknown, res: MedusaResponse) {
  if (error instanceof Conflict)
    return res.status(409).json({
      message: "A newer revision exists. Reopen the editor before saving.",
    })
  if (error instanceof Invalid)
    return res.status(400).json({ message: error.message })
  throw error
}
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) {
  const seo = req.scope.resolve<SeoService>("seo")
  if (!(await seo.allowed(req, "read"))) return res.sendStatus(403)
  res.setHeader("Cache-Control", "private, no-store")
  try {
    const { kind = "product", id, offset = "0", q = "" } = req.query
    if (
      typeof kind !== "string" ||
      typeof q !== "string" ||
      q.length > 150 ||
      typeof offset !== "string" ||
      !/^\d{1,7}$/.test(offset) ||
      (id !== undefined &&
        (typeof id !== "string" || !/^[-\w.]{1,160}$/.test(id)))
    )
      throw new Invalid("Invalid target.")
    const targets = await seo.targets(req.scope, kind, id, Number(offset), q)
    if (id && !targets.length) return res.sendStatus(404)
    const keys = targets.slice(0, 50).map((t) => t.key)
    const [current, live, history, write, publish, indexing] =
      await Promise.all([
        seo.latest(keys, false),
        seo.latest(keys),
        id ? seo.history(keys[0]) : [],
        seo.allowed(req, "write"),
        seo.allowed(req, "publish"),
        seo.allowed(req, "indexing"),
      ])
    return res.json({
      more: targets.length > 50,
      items: targets.slice(0, 50).map((t) => ({
        ...t,
        current: current.find((r) => r.key === t.key),
        live: live.find((r) => r.key === t.key),
      })),
      history,
      write,
      publish,
      indexing,
    })
  } catch (e) {
    return failure(e, res)
  }
}
export async function POST(
  req: AuthenticatedMedusaRequest<{
    key: string
    version: number
    publish: boolean
    fields: unknown
  }>,
  res: MedusaResponse
) {
  const seo = req.scope.resolve<SeoService>("seo")
  if (
    !(await seo.allowed(req, "read")) ||
    !(await seo.allowed(req, "write")) ||
    (req.body?.publish && !(await seo.allowed(req, "publish")))
  )
    return res.sendStatus(403)
  try {
    const { key, version, publish, fields } = req.body || {}
    if (typeof key !== "string" || !/^\w+:[-\w.]{1,160}$/.test(key))
      throw new Invalid("Invalid target.")
    const indexing = await seo.allowed(req, "indexing")
    if (key === discoveryKey && !indexing) return res.sendStatus(403)
    const [kind, id] = key.split(":")
    const [target] = await seo.targets(req.scope, kind, id)
    if (target?.key !== key) return res.sendStatus(404)
    const saved = await seo.save(
      target,
      version,
      fields,
      publish,
      req.auth_context.actor_id,
      indexing
    )
    let warning
    if (publish && target.path) {
      try {
        await seo.notify(req.scope, target)
      } catch {
        warning = "Published, but search notification failed."
      }
    }
    return res.json({ version: saved, warning })
  } catch (e) {
    return failure(e, res)
  }
}
