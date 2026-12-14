const { defineConfig } = require("@medusajs/framework/utils")
const url = new URL(process.env.DATABASE_URL)
if (
  process.env.CI !== "true" ||
  url.hostname !== "db" ||
  !/^\/seo_test_[0-9a-f]+$/.test(url.pathname)
)
  throw Error("Disposable CI only")
module.exports = defineConfig({
  projectConfig: {
    databaseUrl: url.href,
    databaseDriverOptions: { connection: { ssl: false } },
    http: {
      storeCors: "",
      adminCors: "",
      authCors: "",
      jwtSecret: "isolated-seo-test",
      cookieSecret: "isolated-seo-test",
    },
  },
  admin: { path: "/merchant", disable: process.env.SEO_BROWSER !== "true" },
  plugins: [
    {
      resolve: "@abhi1693/medusa-seo",
      options: {
        token: "x".repeat(32),
        authorize: async () => true,
        pages: [{ key: "page:home", label: "Home", path: "/" }],
      },
    },
  ],
})
