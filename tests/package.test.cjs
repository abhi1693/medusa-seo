const { test } = require("node:test")
const { readFileSync, existsSync } = require("node:fs")
const assert = require("node:assert/strict")
const { execFileSync } = require("node:child_process")
test("built npm package includes public server, type, Admin and migration entrypoints", () => {
  const [manifest] = JSON.parse(
    execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], {
      encoding: "utf8",
    })
  )
  const files = new Set(manifest.files.map((f) => f.path))
  for (const path of [
    "index.js",
    "index.d.ts",
    "api/admin/seo/route.js",
    "api/store/seo/route.js",
    "modules/seo/index.js",
    "modules/seo/migrations/Migration20261214000000.js",
    "admin/index.js",
    "admin/index.mjs",
  ]) {
    const name = ".medusa/server/src/" + path
    assert.ok(files.has(name) && existsSync(name), path)
  }
  assert.equal(require("@abhi1693/medusa-seo").SEO, "seo")
  const admin = require("@abhi1693/medusa-seo/admin")
  assert.ok(admin)
  for (const file of ["index.js", "index.mjs"]) {
    const body = readFileSync(".medusa/server/src/admin/" + file, "utf8")
    for (const zone of [
      "product",
      "product_category",
      "product_tag",
      "product_type",
      "product_collection",
    ])
      assert.ok(body.includes(zone + ".details.after"))
  }
})
