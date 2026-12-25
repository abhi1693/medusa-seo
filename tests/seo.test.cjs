const { test } = require("node:test")
const assert = require("node:assert/strict")
// TypeScript 7 has no compiler API for ts-node.
process.env.TS_NODE_COMPILER ||= require.resolve("@typescript/typescript6")
require("ts-node/register/transpile-only")
const { validate } = require("../src/lib/fields")
const { POST } = require("../src/api/store/seo/route")
const { GET, POST: write } = require("../src/api/admin/seo/route")
const Service = require("../src/modules/seo/service").default
test("free-form per-field overrides and inheritance", () => {
  assert.deepEqual(
    validate({
      title: "  U6 Pro in India  ",
      description: "",
      index: "inherit",
      keywords: "WiFi, networks",
      maxSnippet: "0",
      maxVideoPreview: "-1",
      canonical: "/products/u6-pro",
    }),
    {
      title: "U6 Pro in India",
      keywords: "WiFi, networks",
      maxSnippet: "0",
      maxVideoPreview: "-1",
      canonical: "/products/u6-pro",
    }
  )
  for (const input of [
    null,
    [],
    { title: "<script>" },
    { additional: true },
    { canonical: "//wrong.com" },
    { canonical: "/\\host" },
    { ogImage: "javascript:void(0)" },
    { twitterImage: "https://a:b@wrong.com/" },
    { maxSnippet: "-2" },
    { index: "yes" },
    { description: "a".repeat(1001) },
  ])
    assert.throws(() => validate(input))
})
function response() {
  return {
    setHeader() {},
    sendStatus(code) {
      return code
    },
    json(x) {
      return x
    },
  }
}
test("store reads require server authentication and expose published fields only", async () => {
  const seo = new Service({}, { token: "x".repeat(32) })
  seo.latest = async (keys, live = true) => {
    assert.equal(live, true)
    return [{ key: keys[0], fields: { title: "Public" }, actor: "private" }]
  }
  const req = {
    scope: { resolve: () => seo },
    get: () => "wrong",
    body: { keys: ["page:home"] },
  }
  assert.equal(await POST(req, response()), 403)
  req.get = () => "x".repeat(32)
  assert.deepEqual(await POST(req, response()), {
    entries: { "page:home": { title: "Public" } },
  })
  req.body.keys = Array(101).fill("page:home")
  assert.equal(await POST(req, response()), 400)
})
test("admin denies unconfigured permissions, customer sessions and draft-only publishers", async () => {
  const req = {
    scope: { resolve: () => seo },
    auth_context: { actor_type: "user", actor_id: "u" },
    body: { publish: true },
  }
  let seo = new Service({})
  assert.equal(await GET(req, response()), 403)
  seo = new Service(
    {},
    { authorize: async (_, action) => action !== "publish" }
  )
  assert.equal(await write(req, response()), 403)
  req.auth_context.actor_type = "customer"
  assert.equal(await GET(req, response()), 403)
})
test("site discovery requires indexing permission even for staff with publishing rights", async () => {
  const seo = new Service(
    {},
    { authorize: async (_, action) => action !== "indexing" }
  )
  for (const publish of [false, true]) {
    const req = {
      scope: { resolve: () => seo },
      auth_context: { actor_type: "user", actor_id: "u" },
      body: { key: "site:discovery", fields: {}, version: 0, publish },
    }
    assert.equal(await write(req, response()), 403)
  }
})

test("extra keywords normalize pasted lists without accepting a separate primary field", () => {
  assert.deepEqual(
    validate({ keywords: " WiFi 6, PoE, WIFI 6, ,  access point\npoe " }),
    {
      keywords: "WiFi 6, PoE, access point",
    }
  )
  assert.deepEqual(validate({ keywords: ", ," }), {})
  assert.throws(() => validate({ primaryKeyword: "PoE" }), /Unknown/)
  assert.throws(() => validate({ keywords: "a".repeat(1201) }), /oversized/)
  assert.throws(() => validate({ keywords: "hello, <script>" }), /Invalid/)
})
