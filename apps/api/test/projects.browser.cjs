const { chromium } = require("playwright-core");
module.exports = async ({ base, token, other, call, dealId, contactId }) => {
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
    await page.goto(origin + "/deals/" + dealId, { waitUntil: "domcontentloaded", timeout: 60000 });
    const drawer = page.getByRole("dialog");
    const addCompany = page.getByRole("button", { name: "Add company", exact: true });
    await addCompany.click();
    await drawer.locator('input[name="name"]').fill("Drawer company");
    await drawer.getByRole("button", { name: "Create", exact: true }).click();
    await drawer.waitFor({ state: "hidden" });
    await addCompany.click();
    await drawer.getByText("Add existing", { exact: true }).click();
    await drawer.getByRole("checkbox", { name: /Existing company/ }).check();
    await drawer.getByRole("button", { name: "Save (1)" }).click();
    await drawer.waitFor({ state: "hidden" });
    if ((await call("deals/" + dealId)).details.linkedCompanyIds.length !== 4) throw Error("Company links missing");
    await page.goto(origin + "/customers/" + contactId, { waitUntil: "domcontentloaded", timeout: 60000 });
    await addCompany.click();
    await drawer.locator('input[name="name"]').fill("Contact company");
    await drawer.getByRole("button", { name: "Create", exact: true }).click();
    await drawer.waitFor({ state: "hidden" });
    const section = page.getByRole("button", { name: /^Companies \(2\)$/ });
    await section.waitFor();
    if (await section.getAttribute("aria-expanded") !== "true") throw Error("Company hidden after save");
    await page.getByRole("link", { name: "Contact company", exact: true }).first().waitFor();
    if ((await call("customers/" + contactId)).contactDetails.linkedCompanyIds.length !== 2) throw Error("Contact links missing");
    const linkedCompanies = async () => (await call("customers/" + contactId)).contactDetails.linkedCompanyIds;
    const [originalCompany, secondCompany] = await linkedCompanies();
    await addCompany.click();
    await drawer.getByText("Add existing", { exact: true }).click();
    const companies = page.getByRole("dialog", { name: "Add existing Company" });
    await companies.getByRole("button", { name: "Edit Contact company" }).click();
    const companyEdit = page.getByRole("dialog", { name: "Edit Company" });
    await companyEdit.locator('input[name="name"]').fill("Secondary company");
    await companyEdit.getByRole("button", { name: "Save changes" }).click();
    await companies.getByRole("button", { name: "Unlink Secondary company" }).click();
    await page.getByRole("button", {name: "Unlink company", exact: true}).click();
    await companies.getByRole("button", { name: "Unlink Secondary company" }).waitFor({state:"hidden"});
    await companies.getByRole("checkbox", { name: /Secondary company/ }).check();
    if ((await linkedCompanies()).join() !== originalCompany) throw Error("Wrong company unlinked");
    await companies.getByRole("button", { name: "Save (1)" }).click();
    await companies.waitFor({ state: "hidden" });
    if (!(await linkedCompanies()).includes(secondCompany)) throw Error("Company relink failed");
    await page.getByRole("button", { name: "Delete Secondary company" }).click();
    await page.getByRole("button", { name: "Delete company", exact: true }).click();
    await page.getByRole("button", { name: "Companies (1)", exact: true }).waitFor();
    if ((await linkedCompanies()).join() !== originalCompany) throw Error("Wrong company links after deletion");
    console.log("Multiple company links, edit, unlink, relink and delete passed");
    const timeline = page.getByRole("region", { name: "Activity timeline" });
    const tab = name => timeline.getByRole("button", { name, exact: true });
    await tab("Recent").waitFor();
    await tab("Catch-up").click();
    await timeline.getByText("Recent Wins", { exact: true }).waitFor();
    await timeline.getByText("Risks", { exact: true }).waitFor();
    await tab("Activities").click();
    for (const [name, action] of [["Calls", "Log a call"], ["Emails", "Create an email"], ["Meetings", "Schedule a meeting"], [/^Tasks/, "Create a task"]]) {
      await tab(name).click();
      await tab(action).waitFor();
    }
    await page.getByRole("region", { name: "Contact information" }).getByRole("button", { name: "Note", exact: true }).click();
    await timeline.getByText("Previous contact note", { exact: true }).waitFor();
    await timeline.getByLabel("Search notes").fill("does not match");
    await tab("Create a note").click();
    await page.getByLabel("Note body").fill("Follow up on the product trial");
    await page.locator("#note-follow").check();
    await page.getByRole("button", { name: "Create note", exact: true }).click();
    await timeline.getByText("Follow up on the product trial", { exact: true }).first().waitFor();
    await page.reload({ waitUntil: "domcontentloaded" });
    await tab("Notes").click();
    await timeline.getByText("Follow up on the product trial", { exact: true }).first().waitFor();
    await tab("Tasks (1)").waitFor();
    console.log("Contact activity tabs, saved note and follow-up passed");
    for (const [section, action, field, value, submit] of [
      ["Calls", "Log a call", "notes", "Trial call", "Log call"],
      ["Meetings", "Schedule a meeting", "title", "Trial meeting", "Schedule meeting"],
      ["Emails", "Log an email", "title", "Trial email", "Save activity"],
    ]) {
      await tab(section).click();
      await tab(action).click();
      await page.locator('[name="' + field + '"]:visible').first().fill(value);
      await page.locator('button[type="submit"]:visible').filter({ hasText: submit }).click();
      await page.locator('[name="' + field + '"]:visible').first().waitFor({state: "hidden"});
      const feed = await call("insights/all-activities");
      const entry = feed.entries.find(item => item.title === value || item.detail === value);
      if ((entry?.link?.id ?? entry?.recordId) !== contactId || (entry?.link?.kind ?? entry?.recordKind) !== "contact")
        throw Error("Missing contact association for " + section);
      console.log(section + " linked to contact");
    }
    await tab("Create an email").click();
    const recipient = await page.locator('input[name="address"]:visible').inputValue();
    if (recipient !== (await call("customers/" + contactId)).email) throw Error("Wrong email recipient");
    await page.locator('input[name="subject"]:visible').fill("Trial draft");
    await page.locator('textarea[name="body"]:visible').fill("Draft for the trial");
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await timeline.getByText("Trial draft", { exact: true }).first().waitFor();
    await tab("Notes").click();
    await timeline.getByLabel("Search notes").fill("Previous");
    await timeline.getByText("Previous contact note", { exact: true }).waitFor();
    await timeline.getByLabel("Search notes").fill("product trial");
    await timeline.getByText("Previous contact note", { exact: true }).waitFor({ state: "hidden" });
    await timeline.getByText("Follow up on the product trial", { exact: true }).first().waitFor();
    const companyId = (await call("customers/" + contactId)).contactDetails.linkedCompanyIds[0];
    await page.goto(origin + "/accounts/" + companyId, { waitUntil: "domcontentloaded" });
    await tab("Notes").click();
    await timeline.getByText("Follow up on the product trial", { exact: true }).first().waitFor();
    console.log("Contact draft, notes search and linked company timeline passed");
    await page.goto(origin + "/customers", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Next page", exact: true }).click();
    await page.getByRole("button", { name: "Create Contact", exact: true }).click();
    for (const [field, value] of Object.entries({
      email: "newcontact@example.invalid", name: "Newest Contact", company: "Existing company", phone: "9876543210",
      "mailing-city": "Mumbai", "mailing-state": "Maharashtra"
    })) await drawer.locator('input[name="' + field + '"]').fill(value);
    await drawer.getByRole("button", { name: "Create", exact: true }).click();
    await drawer.waitFor({state: "hidden"});
    await page.getByRole("link", {name: "Open Newest Contact", exact: true}).waitFor();
    await page.getByText("Page 1 of 2", {exact: true}).waitFor();
    console.log("New contact visible on first page");
    await page.goto(origin + "/accounts/" + companyId, { waitUntil: "domcontentloaded" });
    const openContacts = async () => {
      await page.getByRole("button", { name: "Add contact", exact: true }).click();
      await page.getByRole("button", { name: "Add existing", exact: true }).click();
    };
    await openContacts();
    const contacts = page.getByRole("dialog", { name: "Add existing Contact" });
    await contacts.getByRole("checkbox", { name: /Newest Contact/ }).waitFor();
    if (await contacts.getByRole("button", { name: /^(Edit|Delete) / }).count()) throw Error("Contact actions visible in picker");
    await contacts.getByRole("button", { name: "Done" }).click();
    console.log("Diagnostic", (await call("accounts/"+companyId)).name, await page.locator("section[aria-label^=Associated]").first().innerText(),await page.locator("button[aria-label^=Edit]").evaluateAll(els=>els.map(e=>e.ariaLabel)));
    await page.getByRole("button", { name: "Edit Newest Contact" }).click();
    const editor = page.getByRole("dialog", { name: "Edit Contact" });
    await editor.locator('input[name="name"]').fill("Renamed Contact");
    await editor.getByRole("button", { name: "Save changes" }).click();
    await editor.waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Delete Renamed Contact" }).click();
    const confirm = page.getByRole("dialog", { name: "Delete contact?" });
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: "Delete Renamed Contact" }).click();
    await confirm.getByRole("button", { name: "Delete contact" }).click();
    await confirm.waitFor({ state: "hidden" });

    await page.reload({ waitUntil: "domcontentloaded" });
    await openContacts();
    await contacts.getByRole("checkbox").first().waitFor();
    await contacts.getByRole("button", { name: "Done" }).click();
    if (await page.getByRole("button", { name: "Edit Renamed Contact" }).count()) throw Error("Deleted contact still visible");

    console.log("Company contact edit, cancel and delete passed");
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
