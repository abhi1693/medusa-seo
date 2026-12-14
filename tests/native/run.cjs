const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const { randomBytes } = require("node:crypto")
const { execFileSync, spawnSync, spawn } = require("node:child_process")
const { Client } = require("pg")

async function run() {
  const url = new URL(process.env.DATABASE_URL)
  if (
    process.env.CI !== "true" ||
    process.env.NODE_ENV !== "test" ||
    url.hostname !== "db" ||
    url.username !== "seo_test" ||
    url.pathname !== "/seo_test"
  )
    throw Error("Requires the disposable plugin CI database.")
  const db = new Client({ connectionString: url.href })
  const name = "seo_test_" + randomBytes(8).toString("hex")
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "seo-plugin-"))
  const plugin = path.resolve(__dirname, "../..")
  await db.connect()
  await db.query('CREATE DATABASE "' + name + '"')
  try {
    const modules = path.join(root, "node_modules")
    fs.mkdirSync(modules)
    for (const dep of fs.readdirSync(path.join(plugin, "node_modules"))) {
      if (dep !== "@abhi1693")
        fs.symlinkSync(
          path.join(plugin, "node_modules", dep),
          path.join(modules, dep)
        )
    }
    fs.mkdirSync(path.join(modules, "@abhi1693"))
    const installed = path.join(modules, "@abhi1693", "medusa-seo")
    fs.mkdirSync(installed)
    const packed = execFileSync(
      "npm",
      ["pack", "--ignore-scripts", "--silent", "--pack-destination", root],
      {
        cwd: plugin,
        encoding: "utf8",
      }
    ).trim()
    execFileSync("tar", [
      "-xzf",
      path.join(root, packed),
      "--strip-components=1",
      "-C",
      installed,
    ])
    fs.mkdirSync(path.join(root, "src"))
    fs.writeFileSync(path.join(root, "src", "index.ts"), "export {}\n")
    for (const file of ["medusa-config.js", "verify.js"])
      fs.copyFileSync(path.join(__dirname, file), path.join(root, file))
    fs.writeFileSync(
      path.join(root, "package.json"),
      '{"name":"seo-ci","version":"1.0.0","dependencies":{"@medusajs/medusa":"2.22.4"}}'
    )
    fs.copyFileSync(
      path.join(plugin, "tsconfig.json"),
      path.join(root, "tsconfig.json")
    )
    url.pathname = "/" + name
    const password = randomBytes(22).toString("hex")
    for (const [mode, ...args] of [
      ["test", "build"],
      ["test", "db:migrate"],
      ["test", "exec", "./verify.js"],
      ["test", "user", "-e", "editor@example.test", "-p", password],
    ]) {
      const result = spawnSync(
        process.execPath,
        [require.resolve("@medusajs/cli/cli.js"), ...args],
        {
          cwd: root,
          env: { ...process.env, NODE_ENV: mode, DATABASE_URL: url.href },
          stdio: "inherit",
        }
      )
      if (result.status !== 0)
        throw Error("Medusa " + args.join(" ") + " failed")
    }
    if (process.env.SEO_BROWSER)
      fs.cpSync(
        path.join(root, ".medusa/server/public"),
        path.join(root, "public"),
        { recursive: true }
      )
    const server = spawn(
      process.execPath,
      [require.resolve("@medusajs/cli/cli.js"), "start", "--port", "9028"],
      {
        cwd: root,
        env: { ...process.env, DATABASE_URL: url.href },
        stdio: ["ignore", "inherit", "inherit"],
      }
    )
    const stopped = new Promise((resolve) => server.on("exit", resolve))
    try {
      const deadline = Date.now() + 60000
      let response
      while (Date.now() < deadline && server.exitCode === null) {
        response = await fetch("http://127.0.0.1:9028/health").catch(() => null)
        if (response) break
        await new Promise((resolve) => setTimeout(resolve, 200))
      }
      const assert = require("node:assert/strict")
      assert.equal(response?.status, 200)
      for (const method of ["GET", "POST"])
        assert.equal(
          (await fetch("http://127.0.0.1:9028/admin/seo", { method })).status,
          401
        )
      const base = "http://127.0.0.1:9028"
      const login = await fetch(base + "/auth/user/emailpass", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: "editor@example.test", password }),
      })
      assert.equal(login.status, 200)
      const headers = {
        Authorization: "Bearer " + (await login.json()).token,
        "content-type": "application/json",
      }
      const detail = await fetch(base + "/admin/seo?kind=page&id=home", {
        headers,
      })
      assert.equal(detail.status, 200)
      assert.equal((await detail.json()).items[0].current.version, 3)
      const save = () =>
        fetch(base + "/admin/seo", {
          headers,
          method: "POST",
          body: JSON.stringify({
            key: "page:home",
            version: 3,
            publish: true,
            fields: { title: "Store homepage" },
          }),
        })
      assert.equal((await save()).status, 200)
      assert.equal((await save()).status, 409)
      const issue = await fetch(base + "/admin/api-keys", {
        headers,
        method: "POST",
        body: JSON.stringify({ title: "SEO test", type: "publishable" }),
      })
      assert.equal(issue.status, 200)
      const key = (await issue.json()).api_key.token
      const read = (token) =>
        fetch(base + "/store/seo", {
          headers: {
            "x-publishable-api-key": key,
            "x-seo-token": token,
            "content-type": "application/json",
          },
          method: "POST",
          body: JSON.stringify({ keys: ["page:home"] }),
        })
      assert.equal((await read("wrong")).status, 403)
      const live = await read("x".repeat(32))
      assert.equal(live.status, 200)
      assert.deepEqual(await live.json(), {
        entries: { "page:home": { title: "Store homepage" } },
      })
      console.log("Admin authentication and optimistic conflict passed")
      if (process.env.SEO_BROWSER)
        await require("./browser.cjs")(
          base,
          password,
          (
            await (
              await fetch(base + "/admin/seo?kind=product", { headers })
            ).json()
          ).items[0].key.split(":")[1]
        )
    } finally {
      server.kill("SIGTERM")
      await stopped
    }
  } finally {
    await db.query('DROP DATABASE "' + name + '" WITH (FORCE)')
    await db.end()
    fs.rmSync(root, { recursive: true, force: true })
  }
}
run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
