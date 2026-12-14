const assert = require("node:assert/strict")
exports.default = async ({ container }) => {
  const seo = container.resolve("seo")
  const [page] = await seo.targets(container, "page", "home")
  for (const kind of [
    "product",
    "product_category",
    "product_collection",
    "product_type",
    "product_tag",
  ])
    await seo.targets(container, kind)
  assert.equal(seo.accepts("x".repeat(32)), true)
  const { createProductsWorkflow } = require("@medusajs/medusa/core-flows")
  const {
    result: [product],
  } = await createProductsWorkflow(container).run({
    input: {
      products: [
        {
          title: "U6 Pro",
          handle: "u6-pro",
          status: "draft",
          subtitle: "Indoor Wi-Fi 6 access point with PoE.",
          options: [{ title: "Model", values: ["Default"] }],
          variants: [
            {
              title: "Default",
              manage_inventory: false,
              options: { Model: "Default" },
            },
          ],
        },
      ],
    },
  })
  const [draft] = await seo.targets(container, "product", product.id)
  assert.equal(draft.path, undefined)
  assert.equal(
    (await seo.targets(container, "product", undefined, 0, "Pro"))[0].key,
    draft.key
  )
  const [site] = await seo.targets(container, "site", "discovery")
  assert.equal(site.key, "site:discovery")
  await assert.rejects(
    seo.save(site, 0, { paths: "/hidden" }, false, "a", false),
    /permission/
  )
  await assert.rejects(
    seo.save(site, 0, { paths: "/" }, true, "a", true),
    /prefix/
  )
  await assert.rejects(
    seo.save(page, 0, { bots: "Foo" }, true, "a", true),
    /Unknown/
  )
  await seo.save(site, 0, { excluded: "policies" }, true, "a", true)
  await seo.save(site, 1, { bots: "PrivateBot" }, false, "b", true)
  assert.deepEqual((await seo.latest([site.key]))[0].fields, {
    excluded: "policies",
  })
  assert.equal((await seo.history(site.key)).length, 2)
  const keys = [page.key]
  await seo.save(page, 0, { title: "Original" }, true, "a", false)
  await seo.save(
    page,
    1,
    { title: "Draft", index: "noindex" },
    false,
    "b",
    true
  )
  assert.equal((await seo.latest(keys))[0].fields.title, "Original")
  await assert.rejects(
    seo.save(page, 2, { index: "noindex" }, true, "b", false),
    /permission/
  )
  const writes = await Promise.allSettled(
    ["A", "B"].map((title) => seo.save(page, 2, { title }, true, "a", true))
  )
  assert.equal(writes.filter((x) => x.status === "fulfilled").length, 1)
  assert.equal((await seo.history(page.key)).length, 3)
  console.log("Draft isolation, permissions and concurrent writes passed")
}
