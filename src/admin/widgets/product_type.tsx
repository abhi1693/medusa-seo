import { defineWidgetConfig } from "@medusajs/admin-sdk"
import { Widget } from "../lib/editor"
export default function SeoWidget({ data }: { data: { id: string } }) {
  return <Widget kind="product_type" id={data.id} />
}
export const config = defineWidgetConfig({ zone: "product_type.details.after" })
