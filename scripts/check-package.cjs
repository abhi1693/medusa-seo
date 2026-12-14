const assert = require("node:assert/strict")
const { execFileSync } = require("node:child_process")
const { mkdtempSync, mkdirSync, rmSync, writeFileSync } = require("node:fs")
const { createRequire } = require("node:module")
const path = require("node:path")
const { getResolvedPlugins } = require("@medusajs/framework/utils")
const manifest = require("../package.json")

async function check() {
  const dir = mkdtempSync(path.join(process.cwd(), ".package-test-"))
  try {
    const [tar] = JSON.parse(
      execFileSync(
        "npm",
        ["pack", "--ignore-scripts", "--json", "--pack-destination", dir],
        { encoding: "utf8" }
      )
    )
    const { name, version } = manifest
    assert.equal(tar.name, name)
    assert.equal(tar.version, version)
    const files = new Set(tar.files.map((file) => file.path))
    for (const file of manifest.config.release.requiredFiles)
      assert.ok(files.has(file), file)

    const dest = path.join(dir, "node_modules", name)
    mkdirSync(dest, { recursive: true })
    execFileSync("tar", [
      "-xzf",
      path.join(dir, tar.filename),
      "--strip-components=1",
      "-C",
      dest,
    ])
    // Give the consumer its own package scope to avoid resolving self-references.
    const consumer = path.join(dir, "package.json")
    writeFileSync(consumer, '{"private":true}')
    const load = createRequire(consumer)
    assert.equal(load(name + "/package.json").version, version)
    assert.equal(load(name).SEO, "seo")
    assert.equal(load(name + "/discovery").discoveryKey, "site:discovery")
    const [plugin] = await getResolvedPlugins(dir, { plugins: [name] })
    assert.equal(plugin.resolve, path.join(dest, ".medusa/server/src"))
    assert.equal(plugin.modules.length, 1)
    assert.ok(load(plugin.modules[0].resolve).default)
    assert.equal(plugin.admin.resolve, name + "/admin")
    assert.ok(load(plugin.admin.resolve).widgetModule)
    // Medusa UI uses bundler-only ESM imports. The native Admin build runs Vite.
    execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `import { accessSync } from "node:fs"
       import { sitemapFiles } from "${name}/discovery"
       const admin = import.meta.resolve("${name}/admin")
       accessSync(new URL(admin))
       if (!admin.endsWith("/admin/index.mjs") || typeof sitemapFiles !== "function") process.exit(1)`,
      ],
      { cwd: dir, stdio: "inherit" }
    )
    for (const api of ["admin", "store"]) {
      const route = load(path.join(plugin.resolve, "api", api, "seo/route"))
      assert.equal(typeof route.POST, "function")
      if (api === "admin") assert.equal(typeof route.GET, "function")
    }
    console.log(
      "Verified Medusa discovery and consumer exports in " + tar.filename
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
check().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
