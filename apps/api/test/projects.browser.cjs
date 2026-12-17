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
    await page.goto(origin + "/projects", { waitUntil: "domcontentloaded", timeout: 60000 });
    const click = (name) => page.getByRole("button", { name, exact: true }).first().click();
    await page.getByRole("button", { name: "Sample", exact: true }).waitFor();
    const styled = await page.locator(".projects-root").evaluate((root) => {
      const tabs = getComputedStyle(root.querySelector("nav dl"));
      return (
        tabs.display === "grid" &&
        parseFloat(tabs.columnGap) >= 14 &&
        getComputedStyle(root.querySelector(".projects-grid")).display === "grid" &&
        root.querySelectorAll("nav .card").length === 6 &&
        getComputedStyle(root.querySelector("nav [data-selected=true]")).backgroundColor ===
          "rgb(250, 253, 255)"
      );
    });
    if (!styled) throw Error("Projects dashboard styles missing");
    await page.getByPlaceholder("Search projects").fill("missing");
    await page.getByText("No matching projects").waitFor();
    await page.getByRole("columnheader", { name: "Owner" }).waitFor();
    await page.getByPlaceholder("Search projects").clear();
    await click("New Project");
    const panel = await page.getByRole("dialog").boundingBox();
    if (!panel || panel.x + panel.width !== page.viewportSize().width || panel.width < 900)
      throw Error("New Project drawer is not aligned to the right");
    await click("Browse Templates");
    await click("Use template");

    if ((await page.getByLabel("Task", { exact: true }).count()) !== 4) throw Error("Starter template");
    await click("Cancel");
    for (const width of [1400, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(500);
      if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth))
        throw Error("Dashboard overflow " + width);
      await page
        .locator("nav .card")
        .filter({ hasText: "Project Templates" })
        .getByText("3", { exact: true })
        .waitFor();
      const filter = await page.getByLabel("Filter by group").boundingBox();
      if(!filter || filter.width<115) throw Error("Group filter collapsed");
      if (width === 390) {
        await click("New Project");
        const mobilePanel = await page.getByRole("dialog").boundingBox();
        if (!mobilePanel || mobilePanel.width > width) throw Error("Mobile drawer overflow");
        await click("Cancel");
      }
    }
    await page.setViewportSize({ width: 1400, height: 930 });
    await click("Project Groups");
    await page.getByText("15 contacts", { exact: true }).waitFor();
    await page.getByText("All contacts by category").last().click();
    await click("Active Projects");
    await click("New Project");
    await page.getByLabel("Project Title").fill("Skin care");
    await click("Add new group");
    await page.getByLabel("Group Name").fill("Sales");
    await page.getByLabel("Company", { exact: true }).selectOption("example");
    await page.getByLabel("Distributor", { exact: true }).check();
    await page.getByText("10 contacts", { exact: true }).waitFor();
    await page.locator("dialog").last().getByRole("button", { name: "Add", exact: true }).click();
    await page.locator("dialog").getByText("Test contact 7", { exact: true }).waitFor();
    await click("+ Add Task");
    await page.getByLabel("Task", { exact: true }).fill("Review");
    await click("Add");
    await click("Skin care");
    await page.getByLabel("Complete Review").check();
    await click("Save");
    await page.getByText("100%", { exact: true }).waitFor();
    await click("Skin care");
    await click("Cancel");
    await click("Active Projects");
    if (await page.getByText("Skin care", { exact: true }).count())
      throw Error("Completed project counted as active");
    await click("Completed Projects");
    await click("Skin care");
    await click("Archive");
    await click("Skin care");
    await click("Restore");
    await page.getByText("100%", { exact: true }).waitFor();
    await click("Project Templates");
    await click("New Template");
    await page.getByLabel("Project Title").fill("Launch");
    await page.getByLabel("Description").fill("Send samples");
    await click("Add");
    await page.getByRole("button", { name: "Launch", exact: true }).waitFor();
    await click("Public Projects");
    await click("New Project");
    await page.getByLabel("Project Title").fill("Shared launch");
    await page.getByRole("combobox", { name: "Template" }).selectOption({ label: "Launch" });
    if ((await page.getByLabel("Description").inputValue()) !== "Send samples")
      throw Error("Template was not applied");
    await click("Add");
    await page.getByRole("button", { name: "Shared launch", exact: true }).waitFor();
    await click("Public Projects");
    await click("List");
    await page.getByRole("columnheader", { name: "Owner" }).waitFor();
    await page.getByPlaceholder("Search projects").fill("Shared");
    await page.getByText("Shared launch", { exact: true }).waitFor();
    auth = other;
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Shared launch", exact: true }).waitFor();
    if (
      (await page.getByRole("button", { name: "New Project" }).count()) ||
      (await page.getByText("Skin care", { exact: true }).count())
    )
      throw Error("Viewer access");
    console.log("Projects browser passed");
  } finally {
    await browser.close();
  }
};
