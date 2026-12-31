const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
module.exports = async ({ base, token, other, call, plan }) => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 930 } });
    const origin = "http://localhost:3000";
    page.setDefaultTimeout(16000);
    let auth = token;
    const errors = [];
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.error("Page error", e.message.slice(0, 180));
    });
    await page.context().addCookies([{ name: "uh_session", value: "1", url: origin }]);
    // The isolated Nest server owns all fixture data. Never forward tests to the working CRM.
    await page.route(origin + "/api/**", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      const path =
        url.pathname === "/api/auth/session"
          ? "auth/me"
          : url.pathname.replace(/^\/api\/crm\//, "") + url.search;
      if (path.startsWith("/")) return route.abort();
      const res = await fetch(base + path, {
        method: req.method(),
        headers: { authorization: "Bearer " + auth, "content-type": "application/json" },
        body: req.postData() ?? undefined,
      });
      const body = await res.text();
      if (!res.ok) console.error("API", path, res.status, body.slice(0, 140));
      return route.fulfill({ status: res.status, contentType: "application/json", body });
    });
    const open = async (section) => {
      await page.goto(origin + "/marketing/" + section, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.locator("main h1").first().waitFor();
      console.log("Page", section);
    };
    const button = (name, scope = page) => scope.getByRole("button", { name, exact: true });
    const click = async (name) => button(name).first().click();
    const dialog = page.getByRole("dialog");
    const create = async () => {
      await click("Create campaign");
      await dialog.getByLabel("Campaign name").fill("Browser exhibition");
      await dialog.getByLabel("Campaign type").selectOption("Exhibition");
      await dialog.getByLabel("Objective").fill("Collect trial requests");
      await dialog.getByLabel("Venue / booth").fill("Hall B");
      await dialog.getByLabel("Campaign content").fill("Exhibition test");
      await dialog.locator("input[type=checkbox]").first().check();
      await dialog.locator("input[type=checkbox]").nth(1).check();
      await click("Save draft");
      await page.getByRole("heading", { name: "Browser exhibition" }).first().waitFor();
    };
    for (let i = 0; i < 21; i++)
      await call("marketing/campaigns", { plan: { ...plan, name: "Pagination " + i } });
    await open("campaigns");
    await click("Next page");
    await page.getByText("Page 2 of 2").waitFor();
    await click("Previous page");
    await page.getByLabel("Channel", { exact: true }).selectOption("Exhibition");
    await click("Create campaign");
    await click("Cancel");
    await create();
    await click("Edit campaign");
    await dialog.getByLabel("Objective").fill("Collect ingredient requests");
    await click("Save draft");
    await page.getByText("Collect ingredient requests", { exact: true }).first().waitFor();
    for (const a of [
      "Submit for approval",
      "Return to draft",
      "Submit for approval",
      "Approve",
      "Revise draft",
      "Submit for approval",
      "Approve",
    ])
      await click(a);
    page.on("dialog", (d) => d.accept());
    await click("Schedule");
    await click("Cancel schedule");
    for (const tab of [
      "Audience",
      "Products",
      "Content",
      "Leads",
      "Samples",
      "Deals",
      "Budget",
      "Analytics",
      "Activity",
      "Overview",
    ]) {
      await click(tab);
      if (tab === "Leads" || tab === "Deals") {
        const kind = tab === "Leads" ? "lead" : "deal";
        await click("New " + kind);
        await page.getByPlaceholder("Name", { exact: true }).fill("Browser " + kind);
        await page.getByPlaceholder("Email", { exact: true }).fill(kind + "-ui@example.invalid");
        await page.locator('input[name="amount"]').fill("350");
        await click("Save " + kind);
        const target = page
          .locator("section")
          .filter({ has: page.getByRole("heading", { name: new RegExp("^" + tab + " . ") }) })
          .last();
        const current = target
          .locator("div")
          .filter({ hasText: "Browser " + kind })
          .filter({ has: button("Unlink") })
          .last();
        await button("Unlink", current).click();
        const section = page
          .locator("section")
          .filter({ has: page.getByRole("heading", { name: new RegExp("^" + tab + " . [0-9]+") }) })
          .last();
        const pick = page
          .locator("section")
          .filter({ has: page.getByRole("heading", { name: new RegExp("^" + tab + " . ") }) })
          .last();
        await target
          .locator("select[name=id] option")
          .filter({ hasText: "Browser " + kind })
          .waitFor({ state: "attached" });
        const option = await section
          .locator("select[name=id] option")
          .filter({ hasText: "Browser " + kind })
          .getAttribute("value");
        await pick.locator("select[name=id]").selectOption(option);
        await button("Link to campaign", section).click();
        await button("Unlink", current).waitFor();
      }
      if (tab === "Samples") {
        await click("New sample");
        await dialog.locator("select").nth(0).selectOption({ index: 1 });
        await dialog.locator("select").nth(1).selectOption({ index: 1 });
        await dialog.locator("[name=quantity]").fill("50 g");
        await dialog.locator("[name=application]").fill("Lotion");
        await dialog.locator("select[name=assigneeId]").selectOption({ index: 1 });
        await click("Create Sample Request");
        await button("Unlink").first().waitFor();
        const campaignId = new URL(page.url()).searchParams.get("campaign");
        const sampleId = (await call("marketing/campaigns/" + campaignId)).links.find(
          (l) => l.kind === "sample",
        ).recordId;
        const path = "samples/" + sampleId;
        await call(path + "/approve", {}, "PATCH");
        await call(path + "/progress", { trialStatus: "Packed" }, "PATCH");
        await call(path + "/progress", { trialStatus: "Dispatched", courierPartner: "Test courier" }, "PATCH");
        await call(path + "/progress", { trialStatus: "Delivered" }, "PATCH");
        const campaignUrl = page.url();
        for (const [action, status] of [["Start trial", "Testing in progress"], ["Complete trial", "Trial complete"]]) {
          await page.goto(origin + "/" + path, { waitUntil: "domcontentloaded" });
          await click(action);
          await page.waitForURL(origin + "/samples?view=delivered");
          assert.equal((await call(path)).trialStatus, status);
        }
        await call(path, { ...(await call(path)), feedback: "Trial passed" }, "PATCH");
        await page.goto(campaignUrl, { waitUntil: "domcontentloaded" });
        await click("Samples");
        await page.locator("input[name=value]").fill("1250");
        await click("Convert to deal");
        await page
          .getByText(/Trial passed.*Converted/)
          .first()
          .waitFor();
      }
      if (tab === "Budget") {
        await page.getByPlaceholder("Expense ₹").fill("340");
        await page.getByPlaceholder("Invoice reference or description").fill("Hall rent");
        await click("Add expense");
        await page
          .getByText(/Hall rent/)
          .first()
          .waitFor();
      }
    }
    await click("Archive");
    await page
      .getByText(/Exhibition · Archived/i)
      .first()
      .waitFor();
    for (const name of [
      "dashboard",
      "audience",
      "email-marketing",
      "whatsapp-marketing",
      "lead-generation",
      "events",
      "automation",
      "reports",
      "campaigns",
    ]) {
      await open(name);
      if (name === "email-marketing") {
        await click("Check email connection");
        await page.getByText(/Set MARKETING_PUBLIC_URL/).first().waitFor();
      }
      if (name === "audience") {
        await page.getByLabel("Marketing channel").selectOption("WhatsApp");
        await page.getByLabel("Update consent").selectOption("Granted");
        await page.getByPlaceholder("Source, date or reason").fill("Isolated test opt-in");
        await click("Save");
        await page.locator("span.chip").filter({ hasText: "Granted" }).first().waitFor();
        await page.getByLabel("Update consent").selectOption("Suppressed");
        await page.getByPlaceholder("Source, date or reason").fill("Test opt-out");
        await click("Save");
        await page.locator("span.chip").filter({ hasText: "Suppressed" }).first().waitFor();
        await page.getByLabel("Consent filter").selectOption("Suppressed");
        await page
          .getByText(/Suppression list/)
          .first()
          .click();
      }
    }
    await page.getByPlaceholder("Search campaigns").fill("Browser exhibition");
    await page.getByRole("button", { name: /^Archived/ }).click();
    await page.getByRole("link", { name: "Browser exhibition" }).first().waitFor();
    await click("Campaign calendar");
    await page.getByLabel("Calendar month").waitFor();
    await click("List view");
    auth = other;
    await page.setViewportSize({ width: 390, height: 850 });
    await open("campaigns");
    assert.equal(await button("Create campaign").count(), 0);
    assert.equal(errors.length, 0);
    console.log(
      "PASS browser navigation, create, edit, lifecycle, tabs, expenses, consent, filters, calendar, mobile read-only",
    );
  } catch (error) {
    const page = browser.contexts()[0]?.pages()[0];
    if (page)
      console.log(
        (
          await page
            .locator("main")
            .innerText({ timeout: 1200 })
            .catch(() => "No workspace")
        ).slice(-500),
      );
    throw error;
  } finally {
    await browser.close();
  }
};
