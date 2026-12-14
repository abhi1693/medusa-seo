import { model } from "@medusajs/framework/utils"
export const SeoRevision = model
  .define("seo_revision", {
    id: model.id().primaryKey(),
    scope: model.text(),
    key: model.text(),
    version: model.number(),
    published: model.boolean(),
    fields: model.json(),
    actor: model.text(),
  })
  .indexes([{ on: ["scope", "key", "version"], unique: true }])
