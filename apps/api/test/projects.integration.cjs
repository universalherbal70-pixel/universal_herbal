// Run from the repository root. Uses only a fresh, isolated schema on local PostgreSQL.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const cp = require("node:child_process");
// Browser tests use the same disposable workspace as the API.
require("dotenv").config({ quiet: true });
const schema = "projects_test_" + crypto.randomBytes(6).toString("hex");
const url = new URL(process.env.DATABASE_URL);
assert(["localhost", "127.0.0.1"].includes(url.hostname));
url.searchParams.set("schema", schema);
Object.assign(process.env, {
  DATABASE_URL: url.toString(),
  MONGODB_URI: "",
  REDIS_URL: "redis://[::1]:6379",
  REDIS_PREFIX: schema,
  JWT_SECRET_FILE: "",
  JWT_SECRET: crypto.randomBytes(40).toString("hex"),
  CRM_SMTP_URL: "",
  MARKETING_PUBLIC_URL: "",
  CRM_MAIL_TRACKING_URL: "",
  CRM_SMTP_FROM: "",
  MARKETING_SEND_ENABLED: "false",
  TWILIO_AUTH_TOKEN: "",
});
require("ts-node").register({
  project: "apps/api/tsconfig.json",
  transpileOnly: true,
  compilerOptions: { module: "CommonJS", moduleResolution: "node" },
  moduleTypes: { "**/packages/**/*.ts": "cjs" },
});
const { NestFactory } = require("@nestjs/core");
const { ValidationPipe } = require("@nestjs/common");
const { PrismaService } = require("../src/prisma/prisma.service.ts");
const { AppModule } = require("../src/app.module.ts");
async function test() {
  const db = new PrismaService();
  const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
  let started = false;
  try {
    cp.execFileSync(
      process.execPath,
      [
        "node_modules/prisma/build/index.js",
        "db",
        "push",
        "--skip-generate",
        "--schema",
        "prisma/schema.prisma",
      ],
      { stdio: "pipe" },
    );
    assert.equal((await db.$queryRawUnsafe("select current_schema() as name"))[0].name, schema);
    started = true;
    app.setGlobalPrefix("api");
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.listen(0, "127.0.0.1");
    const base = (await app.getUrl()) + "/api/";
    const password = crypto.randomUUID();
    const passwordHash = await require("bcryptjs").hash(password, 6);
    const user = (role) =>
      db.user.create({
        data: { role, name: "Test " + role, initials: "TU", email: role + "@example.invalid", passwordHash },
      });
    const admin = await user("admin"),
      viewer = await user("supplier");
    const login = async (email) =>
      (
        await (
          await fetch(base + "auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password }),
          })
        ).json()
      ).accessToken;
    const token = await login(admin.email),
      other = await login(viewer.email);
    assert(token && other);
    const call = async (p, body, method = body ? "POST" : "GET", expected = 0, auth = token) => {
      const res = await fetch(base + p, {
        method,
        headers: { Authorization: "Bearer " + auth, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const text = await res.text();
      if (expected ? res.status !== expected : !res.ok)
        throw Error(method + " " + p + " " + res.status + " " + text.slice(0, 150));
      return res.headers.get("content-type")?.includes("json") ? JSON.parse(text) : text;
    };
    for (let i = 0; i < 16; i++)
      await db.customer.create({
        data: {
          name: "Test contact " + i,
          company: i === 15 ? "Elsewhere" : i % 2 ? " EXAMPLE " : "Example",
          type: i < 5 ? "clinic" : "distributor",
          email: i + "@example.invalid",
          city: "Mumbai",
          state: "MH",
          phone: "123",
          initials: "TC",
        },
      });
    const list = await call("projects");
    assert.equal(list.contacts.filter((c) => c.key === "example").length, 15);
    const group = { company: "example", name: "Clinics", categories: ["clinic"], contactIds: [] };
    await call(
      "projects/groups",
      { ...group, contactIds: [list.contacts.find((c) => c.key === "elsewhere").id] },
      "POST",
      400,
    );
    await call("projects/groups", group, "POST", 403, other);
    const g = await call("projects/groups", group);
    await call("projects/groups", group, "POST", 409);
    const project = {
      title: "Sample",
      ownerId: admin.id,
      groupId: g.id,
      schedule: "Flexible",
      strict: false,
      start: "",
      end: "",
      description: "",
      work: [],
      isPublic: false,
      template: false,
      archived: false,
    };
    await call("projects", { ...project, strict: true }, "POST", 400);
    const p = await call("projects", project);
    const sales = await user("sales");
    const salesToken = await login(sales.email);
    assert(salesToken);
    assert.equal((await call("users/me", undefined, "GET", 200, salesToken)).role, "sales");
    await call("users", undefined, "GET", 200, salesToken);
    await call("users", undefined, "GET", 403, other);
    await call("users/" + sales.id, undefined, "DELETE", 403, salesToken);
    assert.equal((await call("projects", undefined, "GET", 200, salesToken)).projects.length, 1);
    await call("projects/" + p.id, project, "PATCH", 200, salesToken);
    const company = await call("accounts", { name: "Admin company", ownerId: admin.id });
    const path = "accounts/" + company.id;
    await call(path, { name: "Updated by sales" }, "PATCH", 200, salesToken);
    assert.equal((await call(path)).name, "Updated by sales");
    await call(path, undefined, "DELETE", 403, other);
    await call(path, undefined, "DELETE", 200, salesToken);
    const deal = await db.deal.findFirstOrThrow({ where: { name: "Admin company" } });
    const contact = await db.customer.findFirstOrThrow();
    const added = await call("accounts?existingDealId=" + deal.id, { name: "Linked company" }, "POST", 201, salesToken);
    assert.deepEqual(added.linkedDeal.details.linkedCompanyIds, [company.id, added.id]);
    assert.equal(await db.deal.count(), 1);
    const existing = await call("accounts?customerId=" + contact.id, { name: "Existing company" }, "POST", 201, salesToken);
    assert.deepEqual((await call("customers/" + contact.id)).contactDetails.linkedCompanyIds, [existing.id]);
    for (const key of ["existingDealId", "customerId"]) {
      await call("accounts?" + key + "=missing", { name: "Rollback" }, "POST", 404, salesToken);
    }
    assert.equal(await db.businessAccount.count(), 2);
    assert.equal((await call("projects", undefined, "GET", 200, other)).projects.length, 0);
    await call("projects/" + p.id, project, "PATCH", 403, other);
    await call("projects/" + p.id, { ...project, isPublic: true }, "PATCH");
    assert.equal((await call("projects", undefined, "GET", 200, other)).projects.length, 1);
    console.log("Projects API passed");
    if (process.env.PROJECT_BROWSER) {
      await db.workspaceOption.createMany({ data: [
        { group: "customerTypes", value: "clinic", label: "Clinic", position: 0 },
        { group: "customerStatus", value: "new", label: "New", position: 0 },
        { group: "activityKind", value: "email", label: "Email sent", position: 0 },
        { group: "callDirection", value: "outbound", label: "Outbound", position: 0 },
        { group: "callOutcomeLabels", value: "connected", label: "Connected", position: 1 },
        { group: "meetingOutcomes", value: "scheduled", label: "Scheduled", position: 0 },
      ] });
      await db.customer.update({ where: { id: contact.id }, data: { notes: "Previous contact note" } });
      const browser = require("./projects.browser.cjs");
      await browser({ base, token: salesToken, other, call, dealId: deal.id, contactId: contact.id });
    }
  } finally {
    await app.close();
    if (started) {
      if (/^projects_test_[a-f0-9]{12}$/.test(schema))
        await db.$executeRawUnsafe('DROP SCHEMA "' + schema + '" CASCADE');
    }
    await db.$disconnect();
  }
}
test().then(
  () => process.exit(0),
  (err) => {
    console.error(err.message.slice(0, 500), err.stack.split("\n").slice(-5).join("\n"));
    process.exit(1);
  },
);
