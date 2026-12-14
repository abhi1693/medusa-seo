module.exports = async (base, password, productId) => {
  const { chromium } = require(process.env.SEO_PLAYWRIGHT || "playwright")
  const browser = await chromium.launch({ args: ["--no-sandbox"] })
  try {
    const assert = require("node:assert/strict")
    const page = await browser.newPage({
      colorScheme: "dark",
      viewport: { width: 1618, height: 900 },
    })
    const resource = page.getByRole("combobox", { name: "Resource" })
    const choose = async (control, option) => {
      await control.click()
      await page.getByRole("option", { name: option, exact: true }).click()
      await page.getByRole("listbox").waitFor({ state: "hidden" })
    }
    const capture = async (name) =>
      page.screenshot({
        animations: "disabled",
        path: "/shots/" + name + ".png",
      })
    page.on("pageerror", (e) => console.error(e.message))
    page.setDefaultTimeout(12000)
    try {
      await page.goto(base + "/merchant/login")
      await page
        .locator('input[type="email"],input[name="email"]')
        .first()
        .fill("editor@example.test")
      await page.locator('input[type="password"]').fill(password)
      await page.locator('button[type="submit"]').click()
      await page.waitForURL((url) => !url.pathname.includes("login"))
      await page.goto(base + "/merchant/products/" + productId)
      await page.getByRole("button", { name: "Edit SEO" }).click()
      await page
        .getByLabel("Search title")
        .fill("Buy Ubiquiti UniFi U6 Pro WiFi 6 Access Point in India")
      await page
        .getByLabel("Meta description")
        .fill(
          "Shop the UniFi U6 Pro (U6-Pro) with 140 m² coverage, six spatial streams and a Gigabit Ethernet uplink. Check delivery to your PIN code in India."
        )
      const keywords = page.getByLabel("Additional keywords", { exact: true })
      const remove = (word) =>
        page.getByRole("button", { name: "Remove " + word, exact: true })
      const suffix = page.getByRole("combobox", { name: "Site name suffix" })
      assert.equal(await page.getByText(/Primary keyword/i).count(), 0)
      await keywords.fill("WiFi 6")
      await keywords.press("Enter")
      await keywords.fill("Indoor access point")
      await keywords.press(",")
      await keywords.fill("Extra")
      await keywords.press("Enter")
      await keywords.press("Backspace")
      assert.equal(await remove("Extra").count(), 0)
      await keywords.evaluate((el) => {
        const clipboardData = new DataTransfer()
        clipboardData.setData("text/plain", "wifi 6, Test\nPoE")
        el.dispatchEvent(
          new ClipboardEvent("paste", {
            clipboardData,
            bubbles: true,
            cancelable: true,
          })
        )
      })
      await remove("Test").click()
      assert.equal(
        await page.getByRole("button", { name: /^Remove / }).count(),
        3
      )
      await keywords.fill("UniFi")
      await keywords.press("Tab")
      await remove("UniFi").waitFor()
      await suffix.scrollIntoViewIfNeeded()
      await keywords.focus()
      await capture("product")
      await suffix.click()
      await page.getByRole("option", { name: "Include" }).waitFor()
      await capture("suffix")
      await page.getByRole("option", { name: "Include" }).click()
      await keywords.fill("Wireless networking")
      await page.getByRole("button", { name: "Save draft" }).click()
      await page.getByRole("dialog").waitFor({ state: "hidden" })
      await page.goto(base + "/merchant/seo")
      await page.getByText("Draft", { exact: true }).waitFor()
      const search = page.getByRole("searchbox", { name: "Search resources" })
      await search.fill("U6")
      await search.press("Enter")
      await page.getByText("Draft", { exact: true }).waitFor()
      const product = page.getByRole("link", { name: "U6 Pro", exact: true })
      const href = "/merchant/products/" + productId
      await product.waitFor()
      await page.waitForURL((url) => url.searchParams.get("q") === "U6")
      assert.equal(await product.getAttribute("href"), href)
      await capture("product-link")
      await product.focus()
      await product.press("Enter")
      await page.waitForURL(base + href)
      await page.getByRole("button", { name: "Edit SEO" }).waitFor()
      await page.goBack()
      await page.waitForURL(base + "/merchant/seo?q=U6")
      await page
        .getByRole("heading", {
          name: "Search engine optimization",
          exact: true,
        })
        .waitFor()
      await product.waitFor()
      assert.equal(await search.inputValue(), "U6")
      assert.equal(new URL(page.url()).searchParams.get("q"), "U6")
      const boxes = await Promise.all(
        [
          resource,
          search,
          page.getByRole("button", { name: "Search", exact: true }),
        ].map((el) => el.boundingBox())
      )
      assert.ok(boxes[0].width < 300)
      assert.ok(boxes[1].width > boxes[0].width)
      assert.ok(boxes[2].x + boxes[2].width <= 1618)
      for (const box of boxes) {
        assert.ok(Math.abs(box.height - boxes[0].height) < 1)
        assert.ok(Math.abs(box.y - boxes[0].y) < 1)
      }
      await resource.click()
      await page.getByRole("option", { name: "Collections" }).waitFor()
      await capture("resources-dark")
      await page.keyboard.press("Escape")
      await page.getByRole("listbox").waitFor({ state: "hidden" })
      await page.getByText("Edit SEO").click()
      await remove("Wireless networking").waitFor()
      assert.equal(await suffix.textContent(), "Include")
      await page.setViewportSize({ width: 390, height: 844 })
      await keywords.evaluate((el) => el.scrollIntoView({ block: "center" }))
      await capture("keywords-mobile")
      await page.getByRole("button", { name: "Cancel" }).click()
      await page.getByRole("dialog").waitFor({ state: "hidden" })
      await capture("toolbar-mobile")
      const badge = await page.getByText("Draft", { exact: true }).boundingBox()
      const edit = await page.getByText("Edit SEO").boundingBox()
      assert.ok(Math.abs(badge.y - edit.y) < 2)
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        390
      )
      await product.click()
      await page.waitForURL(base + href)
      await page.getByRole("button", { name: "Edit SEO" }).waitFor()
      await page.goBack()
      await page.waitForURL(base + "/merchant/seo?q=U6")
      await page
        .getByRole("heading", {
          name: "Search engine optimization",
          exact: true,
        })
        .waitFor()
      await product.waitFor()
      assert.equal(await search.inputValue(), "U6")
      await page.setViewportSize({ width: 1280, height: 880 })
      await page.emulateMedia({ colorScheme: "light" })
      await page.reload()
      await page.locator("html.light").waitFor()
      await page.getByText("Draft", { exact: true }).waitFor()
      await capture("resources-light")
      await choose(resource, "Pages")
      assert.equal(await search.inputValue(), "")
      await page.getByRole("heading", { name: "Home", exact: true }).waitFor()
      assert.equal(
        await page
          .getByRole("heading", { name: "Home", exact: true })
          .getByRole("link")
          .count(),
        0
      )
      await page.getByText("Edit SEO").click()
      await page.getByLabel("Search title").fill("Editorial title")
      await keywords.fill("WiFi 6, PoE, indoor networks")
      await remove("PoE").click()
      assert.equal(await remove("PoE").count(), 0)
      await page
        .getByLabel("Meta description")
        .fill("A description for the homepage.")
      await page.screenshot({
        animations: "disabled",
        path: "/shots/editor.png",
      })
      await page.getByRole("button", { name: "Save draft" }).click()
      await page.getByText("Draft", { exact: true }).waitFor()
      await page.getByText("Edit SEO").click()
      await remove("indoor networks").waitFor()
      assert.equal(await remove("PoE").count(), 0)
      await page.getByRole("button", { name: "Publish", exact: true }).click()
      await page
        .getByText("Editorial title", { exact: false })
        .first()
        .waitFor()
      await page.getByRole("dialog").waitFor({ state: "hidden" })
      await page.reload()
      await choose(resource, "Pages")
      await page
        .getByText(/Editorial title/)
        .first()
        .waitFor()
      await page.screenshot({
        animations: "disabled",
        path: "/shots/pages.png",
      })
      await page.getByRole("button", { name: "Site discovery" }).click()
      await page
        .getByLabel("Additional blocked path prefixes")
        .fill("/archive/")
      await page.getByLabel("Crawlers blocked sitewide").fill("ExampleBot")
      await page.getByRole("switch", { name: "Collections" }).click()
      await page
        .getByRole("heading", { name: "Sitemap index" })
        .scrollIntoViewIfNeeded()
      await page.screenshot({
        animations: "disabled",
        path: "/shots/discovery.png",
      })
      await page.getByRole("button", { name: "Publish", exact: true }).click()
      await page.getByRole("dialog").waitFor({ state: "hidden" })
      await page.reload()
      await page.getByRole("button", { name: "Site discovery" }).click()
      assert.equal(
        await page.getByRole("switch", { name: "Collections" }).isChecked(),
        false
      )
      assert.equal(
        await page.getByLabel("Additional blocked path prefixes").inputValue(),
        "/archive/"
      )
      await page.setViewportSize({ width: 390, height: 844 })
      await page
        .getByLabel("Crawlers blocked sitewide")
        .scrollIntoViewIfNeeded()
      await page.screenshot({
        animations: "disabled",
        path: "/shots/discovery-mobile.png",
      })
      await page.getByRole("button", { name: "Cancel" }).click()
      await page.getByRole("dialog").waitFor({ state: "hidden" })
      await choose(resource, "Pages")
      await page.getByText("Edit SEO").click()
      await remove("indoor networks").waitFor()
      await page.getByText("Indexing and canonical URL").click()
      await choose(
        page.getByRole("combobox", { name: "Indexing", exact: true }),
        "No index"
      )
      await page.getByText("Social sharing", { exact: true }).click()
      await choose(
        page.getByRole("combobox", { name: "X card" }),
        "Summary with large image"
      )
      await page.getByText("Social sharing", { exact: true }).click()
      await page.getByLabel("Canonical path").fill("/home")
      await page.screenshot({
        animations: "disabled",
        path: "/shots/mobile.png",
      })
      console.log("Browser draft and publish passed")
    } catch (e) {
      await page.screenshot({
        animations: "disabled",
        path: "/shots/error.png",
      })
      throw e
    }
  } finally {
    await browser.close()
  }
}
