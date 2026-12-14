import { Select } from "@medusajs/ui"

const labels: Record<string, string> = {
  product: "Products",
  product_category: "Categories",
  product_collection: "Collections",
  product_type: "Product types",
  product_tag: "Product tags",
  page: "Pages",
  noindex: "No index",
  nofollow: "No follow",
  noimageindex: "Do not index images",
  summary_large_image: "Summary with large image",
}

export function SeoSelect({
  id,
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  id?: string
  label: string
  options: string[]
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <Select.Trigger id={id} aria-label={label}>
        <Select.Value />
      </Select.Trigger>
      <Select.Content>
        {options.map((key) => (
          <Select.Item key={key} value={key}>
            {labels[key] ?? key[0].toUpperCase() + key.slice(1)}
          </Select.Item>
        ))}
      </Select.Content>
    </Select>
  )
}
