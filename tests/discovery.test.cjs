const test = require("node:test")
const assert = require("node:assert/strict")
const {
  discoveryKey,
  validateDiscovery,
  discoveryRobots,
  eligible,
  sitemapFiles,
  discoveryGuide,
} = require("@abhi1693/medusa-seo/discovery")
const origin = "https://store.test"
const page = { section: "pages", key: "page:home", url: origin + "/" }
const product = {
  section: "products",
  key: "product:id",
  url: origin + "/products/pro",
}
test("the plugin validates site-wide settings independently of individual pages", () => {
  assert.equal(discoveryKey, "site:discovery")
  assert.deepEqual(
    validateDiscovery({
      paths: " /archive/\r\n/archive/\n/old",
      bots: "ExampleBot",
      excluded: "policies,collections",
      guide: "off",
      summary: "  Example  ",
    }),
    {
      paths: "/archive/\n/old",
      bots: "ExampleBot",
      excluded: "policies,collections",
      guide: "off",
      summary: "Example",
    }
  )
  for (const bad of [
    null,
    [],
    { title: "test" },
    { bots: "*" },
    { bots: "A\nAllow: /" },
    { paths: "/archive/\nSitemap: /" },
    { paths: "/" },
    { paths: "/sitemap-products.xml" },
    { paths: "//other/" },
    { paths: "/../" },
    { excluded: "private" },
    { excluded: "pages,products,categories,collections,policies" },
    { summary: "\nHi\n# fake" },
    { guide: "yes" },
  ])
    assert.throws(() => validateDiscovery(bad))
})
test("crawler policy protects private routes and respects disabled deployments", () => {
  const settings = { paths: "/internal", bots: "TestBot\nExampleBot" }
  assert.deepEqual(discoveryRobots(null, ["/account"], settings), {
    rules: { userAgent: "*", disallow: "/" },
  })
  assert.deepEqual(discoveryRobots(origin, ["/account"], settings), {
    sitemap: origin + "/sitemap.xml",
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/account", "/internal"] },
      { userAgent: ["TestBot", "ExampleBot"], disallow: "/" },
    ],
  })
})
test("groups only visible canonical URLs and escapes values without adding nested indexes", () => {
  const items = [
    page,
    product,
    product,
    { ...product, url: origin + "/checkout" },
    { ...page, url: origin + "/?a=1&b=2" },
  ]
  const chosen = eligible(origin, items, {}, {}, ["/checkout"])
  const { index, files } = sitemapFiles(origin, chosen)
  assert.deepEqual([...files.keys()], ["pages", "products"])
  assert.equal((index.match(/<sitemap>/g) || []).length, 2)
  assert.ok(
    index.includes("<loc>https://store.test/sitemap-products.xml</loc>")
  )
  assert.ok(files.get("pages").includes("?a=1&amp;b=2"))
  assert.ok(!files.get("products").includes("sitemapindex"))
  assert.equal((files.get("products").match(/<url>/g) || []).length, 1)
  assert.throws(() =>
    eligible(origin, [{ ...page, url: "https://wrong.test/" }], {}, {}, [])
  )
  assert.throws(() =>
    sitemapFiles(origin, [{ ...page, url: origin + "/" + "a".repeat(2048) }])
  )
  for (const settings of [{ paths: "/products/" }, { excluded: "products" }])
    assert.deepEqual(eligible(origin, [product], {}, settings, []), [])
  for (const fields of [
    { index: "noindex" },
    { canonical: "/other" },
    { sitemap: "exclude" },
  ])
    assert.deepEqual(
      eligible(origin, [product], { [product.key]: fields }, {}, []),
      []
    )
})
test("splits large sections on both protocol limits", () => {
  const rows = Array.from({ length: 50001 }, (_, i) => ({
    ...product,
    url: product.url + i,
  }))
  const { files } = sitemapFiles(origin, rows)
  assert.equal(files.size, 2)
  assert.equal((files.get("products").match(/<url>/g) || []).length, 50000)
  assert.ok(files.get("products-2").includes("pro50000"))
  const long = Array.from({ length: 6500 }, (_, i) => ({
    ...page,
    url: page.url + "?" + "&".repeat(1800) + i,
  }))
  const parts = sitemapFiles(origin, long).files
  assert.equal(parts.size, 2)
  for (const xml of parts.values())
    assert.ok(Buffer.byteLength(xml) <= 50 * 1024 * 1024)
})
test("guide honors overrides and page controls", () => {
  const content = {
    name: "Shop",
    summary: "Site",
    paragraphs: [],
    sections: [
      {
        title: "Catalog",
        links: [{ ...product, label: "Pro" }],
        sitemap: true,
      },
    ],
  }
  assert.equal(discoveryGuide(origin, { guide: "off" }, content, {}, []), null)
  const text = discoveryGuide(
    origin,
    { summary: "Custom" },
    content,
    { [product.key]: { index: "noindex" } },
    []
  )
  assert.ok(
    text.includes("> Custom") &&
      text.includes("sitemap.xml") &&
      !text.includes(product.url)
  )
})
