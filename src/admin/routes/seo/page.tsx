import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Container, Heading, Text, Button, Input, Alert } from "@medusajs/ui"
import { useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { SeoSelect } from "../../lib/seo-select"
import { useEntries, Status, Editor } from "../../lib/editor"
import { discoveryKey } from "../../../lib/discovery"
import { catalog, type Target } from "../../../lib/fields"
export default function Seo() {
  const [params, setParams] = useSearchParams()
  const resource = params.get("kind") || "product"
  const kind =
    resource === "page" || Object.hasOwn(catalog, resource)
      ? resource
      : "product"
  const q = (params.get("q") || "").slice(0, 150)
  const start = params.get("offset") || "0"
  const offset = /^\d{1,7}$/.test(start) ? Number(start) : 0
  const [term, search] = useState(q)
  function show(resource: string, query: string, start = 0) {
    const next = new URLSearchParams(params)
    if (resource === "product") next.delete("kind")
    else next.set("kind", resource)
    if (query) next.set("q", query)
    else next.delete("q")
    if (start > 0) next.set("offset", String(start))
    else next.delete("offset")
    setParams(next, { replace: true })
  }
  const [item, select] = useState<Target>()
  const { data, isError, refetch } = useEntries(kind, undefined, offset, q)
  return (
    <Container className="flex flex-col gap-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading>Search engine optimization</Heading>
        {data && (
          <Button
            variant="secondary"
            onClick={() =>
              select({ key: discoveryKey, label: "Site discovery" })
            }
          >
            Site discovery
          </Button>
        )}
      </div>
      <Text className="text-ui-fg-subtle">
        Manage search appearance, social sharing and indexing. Draft changes
        remain private until published.
      </Text>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          show(kind, term)
        }}
      >
        <div className="min-w-0" style={{ flex: "1 1 11rem" }}>
          <SeoSelect
            label="Resource"
            options={[...Object.keys(catalog), "page"]}
            value={kind}
            onChange={(next) => {
              show(next, "")
              search("")
            }}
          />
        </div>
        <div
          className="flex min-w-0 items-center gap-2"
          style={{ flex: "12 1 16rem" }}
        >
          <div className="min-w-0 flex-1">
            <Input
              type="search"
              aria-label="Search resources"
              placeholder="Search by name"
              maxLength={150}
              value={term}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          <Button type="submit" variant="secondary" className="h-8 shrink-0">
            Search
          </Button>
        </div>
      </form>
      {isError ? (
        <Alert variant="error">
          Unable to load SEO. Check your access.{" "}
          <Button onClick={() => refetch()}>Retry</Button>
        </Alert>
      ) : !data ? (
        <Text>Loading…</Text>
      ) : !data.items.length ? (
        <Text>No matching resources.</Text>
      ) : (
        data.items.map((row) => (
          <div
            className="flex flex-wrap items-center gap-2 border-t pt-3 sm:gap-3"
            key={row.key}
          >
            <div className="min-w-0" style={{ flex: "1 1 16rem" }}>
              <Heading level="h3" className="break-words">
                {row.key.startsWith("product:") ? (
                  <Link
                    to={`/products/${encodeURIComponent(row.key.slice("product:".length))}`}
                    className="text-ui-fg-interactive hover:underline focus-visible:underline"
                  >
                    {row.label}
                  </Link>
                ) : (
                  row.label
                )}
              </Heading>
              <Text size="small" className="truncate text-ui-fg-subtle">
                {row.live?.fields.title || "Inherited title"} ·{" "}
                {row.live?.fields.description
                  ? "Custom description"
                  : "Inherited description"}{" "}
                · {row.live?.fields.index || "Default indexing"}
              </Text>
            </div>
            <div className="flex items-center gap-2">
              <Status item={row} />
              <Button
                size="small"
                variant="secondary"
                onClick={() => select(row)}
              >
                {data.write ? "Edit SEO" : "View SEO"}
              </Button>
            </div>
          </div>
        ))
      )}
      <div className="flex justify-end gap-2">
        <Button
          variant="secondary"
          disabled={!offset}
          onClick={() => show(kind, q, offset - 50)}
        >
          Previous
        </Button>
        <Button
          variant="secondary"
          disabled={!data?.more}
          onClick={() => show(kind, q, offset + 50)}
        >
          Next
        </Button>
      </div>
      {item && <Editor item={item} close={() => select(undefined)} />}
    </Container>
  )
}
export const config = defineRouteConfig({ label: "SEO" })
