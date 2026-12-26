import {
  Alert,
  Badge,
  Button,
  Container,
  Drawer,
  Heading,
  Input,
  Label,
  Text,
  Textarea,
  toast,
  usePrompt,
} from "@medusajs/ui"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useId, useState, type ReactNode } from "react"
import { ChevronDownMini, ChevronRightMini } from "@medusajs/icons"
import { Keywords } from "./keywords"
import { SeoSelect } from "./seo-select"
import { DiscoveryFields } from "./discovery"
import {
  discoveryKey,
  validateDiscovery,
  type Discovery,
} from "../../lib/discovery"
import { sdk } from "./client"
import {
  choices,
  limits,
  controls,
  validate,
  type Target,
  type Fields,
  type Revision,
} from "../../lib/fields"
type Item = Target & { current?: Revision; live?: Revision }
type Result = {
  items: Item[]
  more: boolean
  history: Revision[]
  write: boolean
  publish: boolean
  indexing: boolean
}
type Field = Exclude<keyof Fields, "keywords">
const labels: Record<Field, string> = {
  title: "Search title",
  description: "Meta description",
  suffix: "Site name suffix",
  canonical: "Canonical path",
  index: "Indexing",
  follow: "Follow links",
  sitemap: "Sitemap",
  imagePreview: "Image preview",
  imageIndex: "Image indexing",
  maxSnippet: "Maximum snippet characters",
  maxVideoPreview: "Maximum video seconds",
  ogTitle: "Open Graph title",
  ogDescription: "Open Graph description",
  ogImage: "Open Graph image URL",
  ogAlt: "Image alt text",
  ogType: "Open Graph type",
  twitterTitle: "X title",
  twitterDescription: "X description",
  twitterImage: "X image URL",
  twitterAlt: "X image alt text",
  card: "X card",
}
export function useEntries(kind: string, id?: string, offset = 0, q = "") {
  return useQuery({
    queryKey: ["seo", kind, id, offset, q],
    queryFn: () =>
      sdk.client.fetch<Result>("/admin/seo", {
        query: { kind, ...(id ? { id } : { offset: String(offset), q }) },
      }),
    retry: false,
  })
}
function Preview({ item, fields: f }: { item: Item; fields: Fields }) {
  const [view, setView] = useState("Search")
  const social = view === "Open Graph" || view === "X"
  const x = view === "X"
  const title =
    (x && f.twitterTitle) || (social && f.ogTitle) || f.title || item.label
  const description =
    (x && f.twitterDescription) ||
    (social && f.ogDescription) ||
    f.description ||
    item.summary
  const image = (x && f.twitterImage) || f.ogImage
  return (
    <div className="flex flex-col gap-y-2">
      <div className="flex flex-wrap gap-1">
        {["Search", "Mobile", "Open Graph", "X"].map((v) => (
          <Button
            key={v}
            size="small"
            variant={view === v ? "secondary" : "transparent"}
            onClick={() => setView(v)}
          >
            {v}
          </Button>
        ))}
      </div>
      <div
        className="rounded-lg border p-3 break-words"
        style={{ maxWidth: view === "Mobile" ? 320 : undefined }}
      >
        {social && image && /^https:\/\//.test(image) && (
          <img
            referrerPolicy="no-referrer"
            className="mb-2 max-h-40 rounded-md object-contain"
            src={image}
            alt={(x && f.twitterAlt) || f.ogAlt || ""}
          />
        )}
        <Text size="xsmall" className="text-ui-fg-muted">
          {f.canonical || item.path || "No storefront path registered"}
        </Text>
        <div className="text-ui-fg-interactive text-lg">{title}</div>
        <Text size="small">{description || "Storefront description"}</Text>
      </div>
      <Text size="xsmall" className="text-ui-fg-muted">
        Approximate preview. Blank fields inherit storefront defaults.
      </Text>
    </div>
  )
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  return (
    <section className="border-t pt-3">
      <button
        type="button"
        className="flex w-full items-center justify-between rounded-sm txt-small-plus focus-visible:shadow-borders-focus outline-hidden"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        {title}
        {open ? (
          <ChevronDownMini className="text-ui-fg-muted" />
        ) : (
          <ChevronRightMini className="text-ui-fg-muted" />
        )}
      </button>
      <div id={id} hidden={!open}>
        {children}
      </div>
    </section>
  )
}
function Form({
  item: initial,
  data,
  close,
}: {
  item: Item
  data: Result
  close: () => void
}) {
  const [item] = useState(initial)
  const discovery = item.key === discoveryKey
  const canWrite = data.write && (!discovery || data.indexing)
  const [fields, setFields] = useState<Fields & Discovery>(
    item.current?.fields || {}
  )
  const id = useId()
  const [keywordDraft, setKeywordDraft] = useState("")
  const [saving, busy] = useState(false)
  const [error, setError] = useState("")
  const prompt = usePrompt()
  const client = useQueryClient()
  const dirty =
    keywordDraft.trim() !== "" ||
    JSON.stringify(fields) !== JSON.stringify(item.current?.fields || {})
  async function cancel() {
    if (
      !saving &&
      (!dirty ||
        (await prompt({
          title: "Discard changes?",
          description: "Your unsaved edits will be lost.",
          confirmText: "Discard",
          cancelText: "Keep editing",
        })))
    )
      close()
  }
  async function save(publish: boolean) {
    busy(true)
    setError("")
    try {
      const result = await sdk.client.fetch<{ warning?: string }>(
        "/admin/seo",
        {
          method: "POST",
          body: {
            key: item.key,
            fields: discovery
              ? validateDiscovery(fields)
              : validate({
                  ...fields,
                  keywords: (fields.keywords || "") + "," + keywordDraft,
                }),
            version: item.current?.version || 0,
            publish,
          },
        }
      )
      if (result.warning) toast.warning(result.warning)
      else toast.success(publish ? "SEO published" : "Draft saved")
      await client.invalidateQueries({ queryKey: ["seo"] })
      close()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save changes.")
    } finally {
      busy(false)
    }
  }
  function field(k: Field) {
    const value = fields[k] || ""
    const update = (text: string) => setFields((old) => ({ ...old, [k]: text }))
    const props = {
      id: id + "-" + k,
      value,
      disabled:
        !canWrite ||
        saving ||
        (!data.indexing && controls.some((field) => field === k)),
      onChange: (e: { target: { value: string } }) => update(e.target.value),
    }
    return (
      <div key={k} className="flex min-w-0 flex-col gap-y-1.5">
        <Label weight="plus" htmlFor={props.id}>
          {labels[k]}
        </Label>
        {Object.hasOwn(choices, k) ? (
          <SeoSelect
            id={props.id}
            label={labels[k]}
            options={choices[k as keyof typeof choices]}
            value={value || "inherit"}
            onChange={update}
            disabled={props.disabled}
          />
        ) : /description/i.test(k) ? (
          <Textarea
            {...props}
            rows={3}
            maxLength={limits[k as keyof typeof limits]}
          />
        ) : (
          <Input {...props} maxLength={limits[k as keyof typeof limits]} />
        )}
        {["title", "description"].includes(k) && (
          <span className="text-ui-fg-muted txt-compact-xsmall">
            {value.length} characters · Suggested{" "}
            {k === "title" ? "50–60" : "140–160"}
          </span>
        )}
      </div>
    )
  }
  return (
    <Drawer
      open
      onOpenChange={(open) => {
        if (!open) void cancel()
      }}
    >
      <Drawer.Content>
        <Drawer.Header>
          <Drawer.Title>SEO · {item.label}</Drawer.Title>
        </Drawer.Header>
        <Drawer.Body className="flex flex-col gap-y-4 overflow-y-auto">
          {discovery ? (
            <DiscoveryFields
              value={fields}
              onChange={setFields}
              disabled={!canWrite || saving}
            />
          ) : (
            <>
              <Preview item={item} fields={fields} />
              {field("title")}
              {field("description")}
              {field("suffix")}
              <Keywords
                product={item.key.startsWith("product:")}
                disabled={!canWrite || saving}
                value={fields.keywords || ""}
                draft={keywordDraft}
                onDraft={setKeywordDraft}
                onChange={(keywords) =>
                  setFields((old) => ({ ...old, keywords }))
                }
              />
              <Section title="Social sharing">
                <div className="mt-3 flex flex-col gap-y-3">
                  {Object.keys(labels)
                    .filter((k) => /^(og|twitter|card)/.test(k))
                    .map((k) => field(k as Field))}
                </div>
              </Section>
              <Section title="Indexing and canonical URL">
                <fieldset
                  className="mt-3 flex flex-col gap-y-3"
                  disabled={!data.indexing}
                >
                  <Text size="small">
                    Use a path like /products/example. Preview and private page
                    restrictions always apply. Use 0 to disable snippets or
                    video previews, -1 for unlimited.
                  </Text>
                  {controls.map(field)}
                </fieldset>
              </Section>
            </>
          )}
          <Section title="Revision history">
            {!data.history.length && (
              <Text size="small" className="mt-3 text-ui-fg-subtle">
                No revisions yet.
              </Text>
            )}
            {data.history.map((r) => (
              <div key={r.version} className="border-b py-2">
                <Text size="small">
                  #{r.version} · {r.published ? "Published" : "Draft"} ·{" "}
                  {new Date(r.created_at).toLocaleString()}
                </Text>
                <Text size="xsmall">{r.actor}</Text>
                <Button
                  size="small"
                  variant="secondary"
                  disabled={!canWrite || saving}
                  onClick={() => {
                    setKeywordDraft("")
                    setFields(r.fields)
                  }}
                >
                  Load revision {r.version}
                </Button>
              </div>
            ))}
          </Section>
        </Drawer.Body>
        {error && <Alert variant="error">{error}</Alert>}
        <Drawer.Footer>
          <Button variant="secondary" disabled={saving} onClick={cancel}>
            Cancel
          </Button>
          {canWrite && (
            <Button
              disabled={saving}
              variant="secondary"
              onClick={() => save(false)}
            >
              Save draft
            </Button>
          )}
          {data.publish && canWrite && (
            <Button disabled={saving} onClick={() => save(true)}>
              Publish
            </Button>
          )}
        </Drawer.Footer>
      </Drawer.Content>
    </Drawer>
  )
}
export function Editor({ item, close }: { item: Item; close: () => void }) {
  const [kind, id] = item.key.split(":")
  const result = useEntries(kind, id)
  if (result.isError)
    return (
      <Alert variant="error">
        Unable to load revisions. <Button onClick={close}>Close</Button>
      </Alert>
    )
  if (!result.data) return <Text>Loading revisions…</Text>
  return <Form item={result.data.items[0]} data={result.data} close={close} />
}
export function Status({ item }: { item: Item }) {
  return item.current && !item.current.published ? (
    <Badge size="small" color="orange">
      Draft
    </Badge>
  ) : item.live ? (
    <Badge size="small" color="green">
      Published
    </Badge>
  ) : (
    <Badge size="small">Inherited</Badge>
  )
}
export function Widget({ kind, id }: { kind: string; id: string }) {
  const result = useEntries(kind, id)
  const [selected, select] = useState<Item>()
  if ((result.error as { status?: number })?.status === 403) return null
  if (result.isError)
    return (
      <Alert variant="error">
        Unable to load SEO.{" "}
        <Button onClick={() => result.refetch()}>Retry</Button>
      </Alert>
    )
  const item = result.data?.items[0]
  if (!item) return <Text>Loading SEO…</Text>
  return (
    <Container className="flex flex-col gap-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading level="h2">Search engine optimization</Heading>
        <Status item={item} />
        <Button size="small" variant="secondary" onClick={() => select(item)}>
          {result.data?.write ? "Edit SEO" : "View SEO"}
        </Button>
      </div>
      <Text>{item.live?.fields.title || item.label}</Text>
      <Text size="small" className="text-ui-fg-subtle">
        {item.live?.fields.description || item.summary || "Storefront defaults"}
      </Text>
      {selected && <Editor item={selected} close={() => select(undefined)} />}
    </Container>
  )
}
