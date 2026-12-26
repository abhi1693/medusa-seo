# Medusa SEO

A Medusa 2.25.5 plugin for merchant-authored search and social metadata. The SEO route and five catalogue widgets edit the same records. No product descriptions, handles or tags are changed.

## Integration

Install the plugin in your Medusa 2.25.4 or newer 2.x backend with Medusa UI 4.3.11 or newer 4.x, React 19.3.1 or newer 19.x and Node.js 22.22 or later. For earlier Medusa versions, stay on SEO 0.0.1.

```sh
npm install @abhi1693/medusa-seo@0.1.0
```

Add this entry to the `plugins` array in `medusa-config.ts`. Provide an independent random `SEO_TOKEN` of at least 32 bytes to the backend and server renderer only.

```ts
{
  resolve: "@abhi1693/medusa-seo",
  options: {
    token: process.env.SEO_TOKEN,
    storefront: "shop",
    locale: "en-IN",
    pages: [{key:"page:home", label:"Home", path:"/"}],
    authorize: async (req, action) => checkStaffPermission(req, "seo." + action),
    onPublish: async (scope, target) => notifySearch(scope, target.path)
  }
}
```

Supply your own permission checker and optional notification hook. Missing authorization denies staff access. Grant read for browsing catalogue names, summaries and SEO history, write for drafts, publish for publication and indexing for changes to crawl controls. Read and write are also required to publish. Notifications are best effort after commit. Failure returns a warning, never a second revision.

Apply the schema migration and rebuild Admin before restarting the backend.

```sh
npx medusa db:migrate
npm run build
```

The scope is one configured storefront and locale per module instance. Register static or custom pages with unique stable page keys, using letters, digits, underscores, dots or hyphens after the colon. Changing a path preserves history. Resource keys for native items are product, product_category, product_collection, product_type or product_tag followed by a colon and the native ID. The plugin resolves IDs through Query. It does not create public pages. Restrict the server renderer to resources visible to the current customer and channel.

## Product navigation

On the SEO list, product names open the native Admin detail route by ID, including draft products. The separate SEO action opens the metadata drawer. The list keeps the resource, submitted search and offset in the query string so browser Back restores the same results. The [router link](https://reactrouter.com/7.18.2/api/components/Link) inherits the Admin base path.

## HTTP contract

- GET /admin/seo accepts kind, optional id or q and offset. Returns up to 50 entries, permissions, latest and published revisions. Detail includes the last 50 revisions.
- POST /admin/seo takes a complete snapshot with key, version (0 initially), publish (boolean) and fields. Blank fields inherit. A stale version returns 409. Loading an old revision in Admin only changes the form until saved.
- POST /store/seo requires a native publishable key and the server-only x-seo-token header. Send a JSON object with keys (1–100 strings). The entries map contains only published overrides. Never forward this header from a browser or expose the endpoint through a privileged proxy.

The renderer supplies fallback metadata, the trusted public origin, visible routes and mandatory private path restrictions. Product tags supply the default keywords. Use Additional keywords for extra phrases. Enter or comma adds a removable tag. Pasting a comma-separated or multiline list adds several tags at once. The API keeps the `keywords` string comma-separated, normalizes whitespace and drops duplicates without changing product tags. Canonical overrides are site-relative paths and social images are HTTPS URLs. Snippet and video limits use 0 to disable and -1 for unlimited. The previews are illustrative.

The editor uses the public [Select](https://docs.medusajs.com/ui/components/select), [Badge](https://docs.medusajs.com/ui/components/badge) and [Label](https://docs.medusajs.com/ui/components/label) components from Medusa UI 4.2.11. The Dashboard's internal chip input is not a public UI export. The plugin owns keyboard, paste and removal behavior.

## Site discovery

Use **SEO → Site discovery** to draft, publish and restore the shared crawler settings. They use the same revision history and conflict detection as individual pages. Reading uses the normal read permission. Saving also requires write and indexing. Publishing additionally requires publish. Fetch the editor with `GET /admin/seo?kind=site&id=discovery`. The stable key for both POST endpoints is `site:discovery`.

Install the same package in your server renderer and import from `@abhi1693/medusa-seo/discovery`. This entry point has no Medusa runtime dependency. Keep your deployment’s indexing switch outside the editor.

1. Enumerate public candidates with a stable resource key, an absolute URL and a section from `pages`, `products`, `categories`, `collections` or `policies`. Read published fields in batches of up to 100 keys, including `discoveryKey`. Use `const settings = published[discoveryKey] ?? {}` for inherited defaults.
2. Pass the visibility-checked candidates to `eligible(origin, candidates, published, settings, privatePaths)`. It removes duplicate, blocked, noindex, explicitly excluded and noncanonical URLs. Never convert arbitrary overrides into new routes.
3. Pass the result to `sitemapFiles(origin, entries)`. Serve its `index` at `/sitemap.xml` and each entry in its `files` Map at `/sitemap-<key>.xml` with an XML content type. Empty sections are omitted. Large sections split at 50,000 URLs or 50 MiB, with keys such as `products`, `products-2` and `products-3`. The [sitemap index](https://developers.google.com/search/docs/crawling-indexing/sitemaps/large-sitemaps) references sibling URL sets directly. Do not serve partial results on errors.
4. Serve `discoveryRobots(origin, privatePaths, settings)` through a robots.txt serializer. Passing a null origin blocks all crawlers and withholds the index link. Additional blocked path prefixes and crawler names can only tighten the baseline. Use page-level noindex for indexing decisions. A blocked crawler may never read a page directive.
5. Serve `discoveryGuide(origin, settings, content, published, privatePaths)` as UTF-8 plain text at `/llms.txt`. Supply the shop name, summary, paragraphs and groups of labeled links. The editor can replace the summary or disable the guide. Return 404 on a null result.

When indexing is off, withhold child files and the guide and return an empty index. The discovery record has no public page path and does not produce a page notification.

## Development

```sh
docker compose run --rm tools npm ci
docker compose run --rm tools npm run typecheck
docker compose run --rm tools npm run build
docker compose run --rm tools npm run check:package
docker compose -f compose.yaml -f compose.ci.yaml --profile ci run --rm test
docker compose -f compose.yaml -f compose.ci.yaml --profile ci run --rm native
docker compose -f compose.yaml -f compose.ci.yaml --profile ci down
```

The native test packs and installs the built archive in a temporary application with its own disposable PostgreSQL database. For the optional Chromium journey use an isolated native CI service with Playwright and Chromium installed, SEO_BROWSER=true, SEO_PLAYWRIGHT set to the Playwright module location and a writable /shots mount.

## Design notes

Verified against Medusa 2.22.4 on 2026-12-14. The plugin follows [Admin widgets](https://docs.medusajs.com/learn/fundamentals/admin/widgets), [Admin routes](https://docs.medusajs.com/learn/fundamentals/admin/ui-routes), [Query](https://docs.medusajs.com/learn/fundamentals/module-links/query) and [API routes](https://docs.medusajs.com/learn/fundamentals/api-routes). The installed admin-shared injection zones, Dashboard detail layouts and native Admin catalogue route entry points were checked. The revision ledger is isolated from native graphs to prevent private history expansion. Each write is one PostgreSQL insert with a unique scope, resource and version. Deleting a resource leaves history inaccessible by normal resource lookup.

For the optional browser overlay, set SEO_BROWSER_IMAGE to a Node 24 testing image that includes Playwright and Chromium. Set SEO_PLAYWRIGHT to the absolute module path if it is installed outside the plugin.

```sh
mkdir -p screenshots
docker compose -f compose.yaml -f compose.ci.yaml -f compose.browser.yaml --profile ci run --rm native
```

## Publishing

The [Medusa plugin publishing guide](https://docs.medusajs.com/learn/fundamentals/plugins/create#5-publish-plugin-to-npm) uses `medusa plugin:build`. In this package, `npm run build` compiles the backend and Admin extensions into `.medusa/server`. The package check loads the built archive in a separate consumer and verifies module discovery, both Admin entry points, the storefront helpers and HTTP routes.

1. Update the version and lockfile, add release notes under `docs/releases`, and run **Prepare release** on `master` with the exact version, such as `0.1.0`.
2. Review the draft release, tarball, checksum and provenance. Confirm that npm trusts the GitHub repository `abhi1693/medusa-seo`, caller workflow `publish.yml` and environment `npm-publish`.
3. Publish the verified GitHub release. **Publish to npm** uses GitHub Actions OIDC to run `npm publish` on that exact archive with public access and the `latest` tag. It compares the registry bytes with the release asset. For recovery, run the same workflow from `master` using the published tag.
