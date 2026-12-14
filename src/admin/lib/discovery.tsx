import { Heading, Switch, Text, Textarea } from "@medusajs/ui"
import { sections, type Discovery } from "../../lib/discovery"

export function DiscoveryFields({
  value,
  onChange,
  disabled,
}: {
  value: Discovery
  onChange: (v: Discovery) => void
  disabled: boolean
}) {
  const excluded = new Set(value.excluded?.split(",").filter(Boolean))
  const update = (patch: Discovery) => onChange({ ...value, ...patch })
  return (
    <>
      <section className="flex flex-col gap-y-2">
        <Heading level="h2">Sitemap index</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          The storefront lists each nonempty section in /sitemap.xml. Excluded
          sections also lose their links in llms.txt. Page indexing stays
          unchanged.
        </Text>
        <div className="rounded-lg border px-3">
          {sections.map((s) => (
            <div
              key={s}
              className="flex items-center justify-between gap-2 border-b py-2 last:border-b-0"
            >
              <label
                htmlFor={"sitemap-" + s}
                className="flex flex-col txt-small-plus"
              >
                {s[0].toUpperCase() + s.slice(1)}
                <span
                  aria-hidden="true"
                  className="text-ui-fg-muted txt-compact-xsmall"
                >
                  /sitemap-{s}.xml
                </span>
              </label>
              <Switch
                id={"sitemap-" + s}
                checked={!excluded.has(s)}
                disabled={disabled}
                onCheckedChange={(checked) => {
                  const next = new Set(excluded)
                  if (checked) next.delete(s)
                  else next.add(s)
                  update({ excluded: Array.from(next).join(",") })
                }}
              />
            </div>
          ))}
        </div>
      </section>
      <section className="flex flex-col gap-y-3">
        <Heading level="h2">Robots.txt</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          Private routes always stay blocked. Use one entry per line. Blocking
          crawlers can prevent them from seeing a page’s noindex rule.
        </Text>
        <label className="flex flex-col gap-y-1 txt-small-plus">
          Additional blocked path prefixes
          <Textarea
            placeholder="/archive/"
            rows={3}
            disabled={disabled}
            value={value.paths || ""}
            onChange={(e) => update({ paths: e.target.value })}
          />
        </label>
        <label className="flex flex-col gap-y-1 txt-small-plus">
          Crawlers blocked sitewide
          <Textarea
            placeholder="ExampleBot"
            rows={2}
            disabled={disabled}
            value={value.bots || ""}
            onChange={(e) => update({ bots: e.target.value })}
          />
        </label>
      </section>
      <section className="flex flex-col gap-y-3">
        <div className="flex items-center justify-between">
          <label htmlFor="guide" className="txt-medium-plus">
            Publish llms.txt
          </label>
          <Switch
            id="guide"
            checked={value.guide !== "off"}
            disabled={disabled}
            onCheckedChange={(on) => update({ guide: on ? "" : "off" })}
          />
        </div>
        <label className="flex flex-col gap-y-1 txt-small-plus">
          Guide summary
          <Textarea
            placeholder="Use the storefront summary"
            value={value.summary || ""}
            maxLength={500}
            disabled={disabled || value.guide === "off"}
            onChange={(e) => update({ summary: e.target.value })}
          />
        </label>
      </section>
    </>
  )
}
