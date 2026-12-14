import { discoveryKey, validateDiscovery } from "../../lib/discovery"
import { MedusaService } from "@medusajs/framework/utils"
import { SeoRevision } from "./models/seo-revision"
import type { EntityManager } from "@medusajs/framework/mikro-orm/postgresql"
import type { AuthenticatedMedusaRequest } from "@medusajs/framework/http"
import type { MedusaContainer } from "@medusajs/framework/types"
import { timingSafeEqual } from "node:crypto"
import {
  catalog,
  controls,
  Invalid,
  validate,
  type Target,
  type Revision,
} from "../../lib/fields"
export interface Options {
  storefront?: string
  locale?: string
  token?: string
  pages?: Target[]
  authorize?: (
    req: AuthenticatedMedusaRequest,
    action: "read" | "write" | "publish" | "indexing"
  ) => Promise<boolean>
  onPublish?: (scope: MedusaContainer, target: Target) => Promise<void>
}
export class Conflict extends Error {}
export default class SeoService extends MedusaService({ SeoRevision }) {
  private db: EntityManager
  private scope: string
  constructor(
    container: Record<string, unknown> & { manager: EntityManager },
    private options: Options = {}
  ) {
    super(container)
    this.db = container.manager
    this.scope = JSON.stringify([
      options.storefront || "default",
      options.locale || "default",
    ])
  }
  accepts(value: string) {
    const expected = Buffer.from(this.options.token || "")
    const got = Buffer.from(value)
    return (
      expected.length >= 32 &&
      got.length === expected.length &&
      timingSafeEqual(expected, got)
    )
  }
  async allowed(
    req: AuthenticatedMedusaRequest,
    action: Parameters<NonNullable<Options["authorize"]>>[1]
  ) {
    return !!(
      req.auth_context?.actor_type === "user" &&
      req.auth_context.actor_id &&
      (await this.options.authorize?.(req, action))
    )
  }
  async targets(
    container: MedusaContainer,
    kind: string,
    id?: string,
    offset = 0,
    search = ""
  ) {
    if (kind === "site" && id === "discovery")
      return [{ key: discoveryKey, label: "Site discovery" }] as Target[]
    if (kind === "page") {
      const pages = (this.options.pages || []).filter((p) =>
        id
          ? p.key === "page:" + id
          : p.label.toLowerCase().includes(search.toLowerCase())
      )
      return pages.slice(offset, offset + 51)
    }
    if (!Object.hasOwn(catalog, kind)) throw new Invalid("Unknown resource.")
    const [label, path] = catalog[kind as keyof typeof catalog]
    const query = container.resolve("query")
    const { data } = await query.graph({
      entity: kind,
      fields: [
        "id",
        label,
        ...(path ? ["handle"] : []),
        ...(kind === "product" ? ["subtitle", "status"] : []),
        ...(kind === "product_category" ? ["is_active", "is_internal"] : []),
      ],
      filters: id
        ? { id }
        : search
          ? { [label]: { $ilike: "%" + search + "%" } }
          : {},
      pagination: { skip: offset, take: 51, order: { id: "ASC" } },
    })
    return (
      data as (Record<string, string> & {
        is_active?: boolean
        is_internal?: boolean
      })[]
    ).map(
      (r): Target => ({
        key: kind + ":" + r.id,
        label: r[label],
        summary: r.subtitle,
        path:
          path &&
          r.handle &&
          (kind !== "product" || r.status === "published") &&
          (kind !== "product_category" || (r.is_active && !r.is_internal))
            ? path + encodeURIComponent(r.handle)
            : undefined,
      })
    )
  }
  async history(key: string): Promise<Revision[]> {
    return this.db.execute(
      "select key, version,published,fields - 'primaryKeyword' as fields,actor,created_at from seo_revision where scope=? and key=? order by version desc limit 50",
      [this.scope, key]
    )
  }
  async latest(keys: string[], live = true): Promise<Revision[]> {
    if (!keys.length) return []
    return this.db.execute(
      `select distinct on (key) key,version,published,fields - 'primaryKeyword' as fields,actor,created_at from seo_revision where scope=? and key in (${keys.map(() => "?").join(",")}) ${live ? "and published" : ""} order by key,version desc`,
      [this.scope, ...keys]
    )
  }
  async save(
    target: Target,
    version: number,
    raw: unknown,
    published: boolean,
    actor: string,
    indexing: boolean
  ) {
    if (
      !Number.isSafeInteger(version) ||
      version < 0 ||
      typeof published !== "boolean"
    )
      throw new Invalid("Invalid revision.")
    const site = target.key === discoveryKey
    if (site && !indexing) throw new Invalid("Indexing permission required.")
    const fields: Record<string, string> = site
      ? validateDiscovery(raw)
      : validate(raw)
    const [latest] = await this.latest([target.key], false)
    if ((latest?.version ?? 0) !== version) throw new Conflict()
    if (!indexing) {
      const [base] = published ? await this.latest([target.key]) : [latest]
      if (controls.some((k) => fields[k] !== base?.fields[k]))
        throw new Invalid("Indexing permission required.")
    }
    // A concurrent writer competes for exactly the same primary key, including on initial creation.
    const rows = await this.db.execute(
      "insert into seo_revision(scope,key,version,published,fields,actor) values (?,?,?,?,?::jsonb,?) on conflict do nothing returning version",
      [
        this.scope,
        target.key,
        version + 1,
        published,
        JSON.stringify(fields),
        actor,
      ]
    )
    if (!rows.length) throw new Conflict()
    return version + 1
  }
  async notify(container: MedusaContainer, target: Target) {
    await this.options.onPublish?.(container, target)
  }
}
