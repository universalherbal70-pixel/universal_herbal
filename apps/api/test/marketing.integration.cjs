// Run from the repository root. Uses only a fresh, isolated schema on local PostgreSQL.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const cp = require("node:child_process");
// Browser tests use the same disposable workspace as the API.
require("dotenv").config({ quiet: true });
const schema = "marketing_test_" + crypto.randomBytes(6).toString("hex");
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
const { MarketingRuntime } = require("../src/campaigns/marketing-runtime.ts");
const { Queue } = require("bullmq");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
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
    const customer = await db.customer.create({
      data: {
        name: "Test contact",
        email: "test@example.invalid",
        company: "Test cosmetics",
        city: "Mumbai",
        state: "MH",
        phone: "+12025550123",
        initials: "TC",
      },
    });
    const product = await db.product.create({
      data: {
        name: "Test ingredient",
        inciName: "Test INCI",
        sku: "TEST",
        botanicalName: "Test",
        category: "test",
        form: "powder",
        price: 200,
        cost: 100,
        unit: "kg",
        description: "Test",
        stock: 20,
      },
    });
    const company = await db.businessAccount.create({ data: { name: "Test account" } });
    const doc = await db.crmDocument.create({
      data: { name: "Test brochure", category: "brochure", mimeType: "application/pdf", size: 0 },
    });
    const plan = {
      name: "Marketing test",
      channel: "Exhibition",
      objective: "Test",
      ownerId: admin.id,
      products: [product.id],
      audience: [customer.id],
      documents: [doc.id],
      accounts: [company.id],
      subject: "Test",
      body: "Test only",
      venue: "Test hall",
      segment: "",
      budget: 1000,
      expected: 3000,
      target: 10,
      conversion: 2,
      startAt: new Date(Date.now() - 5000).toISOString(),
      endAt: new Date(Date.now() + 86400000).toISOString(),
    };
    await call("marketing/email/check", {}, "POST", 403, other);
    assert.equal((await call("marketing/email/check", {})).issues.length, 3);
    const root = "marketing/campaigns";
    await call(root, { plan }, "POST", 403, other);
    await call(root, { plan: { ...plan, products: ["missing"] } }, "POST", 400);
    const live = await call("marketing/live");
    const socket = require("socket.io-client").io(await app.getUrl(), {
      auth: live,
      path: "/marketing-live",
      transports: ["websocket"],
      reconnection: false,
    });
    await new Promise((ok, fail) => {
      socket.once("connect", ok);
      socket.once("connect_error", fail);
    });
    const event = new Promise((ok, fail) => {
      const timeout = setTimeout(() => fail(Error("No campaign event")), 3000);
      socket.once("marketing:changed", () => {
        clearTimeout(timeout);
        ok();
      });
    });
    const { id } = await call(root, { plan }),
      p = root + "/" + id;
    await event;
    socket.disconnect();
    console.log("PASS authenticated Socket.IO campaign event");
    const detail = () => call(p);
    const act = async (action) => call(p + "/action", { action, revision: (await detail()).version });
    await call(p, { plan, revision: 0 }, "PATCH");
    await call(p, { plan, revision: 0 }, "PATCH", 409);
    await call(p + "/action", { action: "approve", revision: 1 }, "POST", 409);
    for (const action of ["submit", "reject", "submit", "approve", "revise", "submit", "approve", "schedule"])
      await act(action);
    const runtime = app.get(MarketingRuntime);
    for (let i = 0; i < 24 && (await detail()).status === "Scheduled"; i++) await sleep(1000);
    assert.equal((await detail()).status, "Active");
    await call(p + "/expense", {
      amount: 100,
      reference: "Test expense",
      revision: (await detail()).version,
    });
    const order = await db.order.create({
      data: {
        number: "TEST",
        customerId: customer.id,
        subtotal: 500,
        tax: 0,
        total: 500,
        city: "Mumbai",
        expectedAt: new Date(),
        paymentStatus: "paid",
      },
    });
    await db.financeDocument.create({
      data: {
        kind: "invoice",
        number: "TEST-INV",
        salesOrderId: order.id,
        sourceNumber: order.number,
        party: customer.name,
        dueOn: "2026-12-31",
        totalCents: 50000,
        creditedCents: 10000,
        finalizedAt: new Date(),
        status: "finalized",
      },
    });
    const quote = await db.quote.create({
      data: {
        id: crypto.randomUUID(),
        number: "QT",
        title: "Quote",
        customer: "Test",
        contact: "Test",
        issuedOn: "2026-12-01",
        validUntil: "2026-12-31",
        currency: "INR",
        lines: [],
        showBrand: false,
      },
    });
    const sample = await db.sampleRequest.create({
      data: {
        requestId: crypto.randomUUID(),
        customerId: customer.id,
        customerName: customer.name,
        contactPerson: "Test",
        productId: product.id,
        productName: product.name,
        productSku: product.sku,
        quantity: "1 kg",
        application: "test",
        requestedOn: "2026-12-01",
        assigneeId: admin.id,
        assigneeName: admin.name,
        trialStatus: "Requested",
        conversionStatus: "Pending",
        createdBy: admin.id,
      },
    });
    for (const kind of ["lead", "deal", "order", "sample", "quote"]) {
      const record =
        { order, quote, sample }[kind] ??
        (await call(kind + "s", {
          name: "Test lead",
          company: "Test account",
          source: "expo",
          value: 500,
          stage: kind === "deal" ? "qualified" : "new",
          email: kind + "@example.invalid",
        }));
      const body = { kind, recordId: record.id };
      await call(p + "/links", body);
      await call(p + "/links", body, "POST", 409);
      await call(p + "/links", body, "DELETE");
      await call(p + "/links", body);
    }
    assert.equal((await detail()).links.length, 5);
    const sampleRoute = "samples/" + sample.id;
    const convert = p + "/samples/" + sample.id + "/convert";
    await call(convert, { value: 500 }, "POST", 400);
    await call(sampleRoute + "/approve", {}, "PATCH");
    const progress = sampleRoute + "/progress";
    await call(progress, { trialStatus: "Dispatched" }, "PATCH", 409);
    await call(progress, { trialStatus: "Packed" }, "PATCH");
    await call(progress, { trialStatus: "Dispatched" }, "PATCH", 400);
    await call(progress, { trialStatus: "Dispatched", courierPartner: "Test courier" }, "PATCH");
    for (const trialStatus of ["Delivered", "Testing in progress", "Trial complete"])
      await call(sampleRoute + "/progress", { trialStatus }, "PATCH");
    await call(
      sampleRoute,
      {
        ...sample,
        feedback: "Accepted trial",
        trackingNumber: "TEST-123",
        dispatchedOn: (await call(sampleRoute)).dispatchedOn,
        trialStatus: "Trial complete",
      },
      "PATCH",
    );
    const converted = await call(convert, { value: 500 });
    await call(convert, { value: 500 }, "POST", 409);
    assert((await detail()).links.some((l) => l.kind === "deal" && l.recordId === converted.id));
    assert.equal((await call(sampleRoute)).conversionStatus, "Converted");
    const catalogue = await call("marketing/catalogue");
    assert.equal(catalogue.orders[0].financeDocument.number, "TEST-INV");
    const { summarize } = require("../../web/components/marketing/model.ts");
    const totals = summarize([await detail()], catalogue);
    assert.equal(totals.revenue, 400);
    assert.equal(totals.roi, "300.0%");
    assert.equal(totals.counts.customers, 1);
    assert.equal(totals.cpl, totals.cac);
    assert.equal(catalogue.products[0].stock, 20);
    assert.equal(catalogue.samples.find((s) => s.id === sample.id).trackingNumber, "TEST-123");
    console.log("PASS linked finance credits, revenue, ROI, stock and sample logistics");
    assert.equal((await call("marketing/report")).campaigns.length, 1);
    assert.equal((await call(root + "?status=Active&q=Marketing&page=1")).total, 1);
    assert((await call("marketing/live")).token);
    await call("marketing/consent", {
      customerId: customer.id,
      channel: "Email",
      state: "Granted",
      evidence: "Test opt-in",
    });
    const mail = await call(root, { plan: { ...plan, channel: "Email" } });
    const endpoint = root + "/" + mail.id + "/action";
    await call(endpoint, { action: "submit", revision: 0 });
    await call(endpoint, { action: "approve", revision: 1 });
    await call(endpoint, { action: "schedule", revision: 2 }, "POST", 400);
    let sent = 0;
    Object.defineProperty(runtime.smtp, "available", { value: true });
    runtime.smtp.verifyConnection = async () => true;
    runtime.smtp.send = async () => {
      sent++;
      return "test-provider";
    };
    process.env.MARKETING_SEND_ENABLED = "true";
    process.env.MARKETING_PUBLIC_URL = "https://example.invalid";
    const realFetch = global.fetch;
    global.fetch = (url, init) => String(url).startsWith("https://example.invalid/api/marketing/unsubscribe/")
      ? realFetch(base + "marketing/unsubscribe/" + String(url).split("/").pop(), init)
      : realFetch(url, init);
    try {
      assert.deepEqual((await call("marketing/email/check", {})).issues, []);
      assert.equal(sent, 0);
    } finally { global.fetch = realFetch; }
    await call(endpoint, { action: "schedule", revision: 2 });
    await runtime.scan();
    for (let i = 0; i < 10 && sent === 0; i++) await sleep(500);
    assert.equal(sent, 1);
    const delivery = await db.marketingDelivery.findFirstOrThrow({ where: { campaignId: mail.id } });
    await runtime.deliver({ data: { id: delivery.id } });
    assert.equal(sent, 1);
    await call("marketing/unsubscribe/" + delivery.token, {}, "POST", 0, "");
    assert.equal((await db.marketingConsent.findFirst()).state, "Suppressed");
    await db.marketingDelivery.update({ where: { id: delivery.id }, data: { status: "Queued" } });
    await runtime.deliver({ data: { id: delivery.id } });
    assert.equal(sent, 1);
    assert.equal(
      (await db.marketingDelivery.findUnique({ where: { id: delivery.id } })).status,
      "Suppressed",
    );
    await call("marketing/consent", {
      customerId: customer.id,
      channel: "WhatsApp",
      state: "Granted",
      evidence: "Test only",
    });
    await call("marketing/consent", {
      customerId: customer.id,
      channel: "Email",
      state: "Granted",
      evidence: "Test opt-in",
    });
    await db.lead.updateMany({ data: { email: customer.email, details: { emailOptOut: true } } });
    await db.marketingDelivery.update({ where: { id: delivery.id }, data: { status: "Queued" } });
    await runtime.deliver({ data: { id: delivery.id } });
    assert.equal(sent, 1);
    assert.equal(
      (await db.marketingDelivery.findUnique({ where: { id: delivery.id } })).error,
      "CRM email opt-out.",
    );
    const wa = await call(root, { plan: { ...plan, channel: "WhatsApp" } });
    const waPath = root + "/" + wa.id + "/action";
    await call(waPath, { action: "submit", revision: 0 });
    await call(waPath, { action: "approve", revision: 1 });
    const original = global.fetch;
    let providerCalls = 0;
    global.fetch = async (url, init) => {
      if (!String(url).startsWith("https://api.twilio.com/")) return original(url, init);
      if (init.method === "POST") {
        providerCalls++;
        if (providerCalls === 1) return new Response(null, { status: 429 });
        return Response.json({ sid: "SM-test" });
      }
      return Response.json({ status: "delivered" });
    };
    try {
      Object.assign(process.env, {
        TWILIO_ACCOUNT_SID: "test",
        TWILIO_AUTH_TOKEN: "fake",
        TWILIO_WHATSAPP_FROM: "+12025550122",
        TWILIO_CONTENT_SID: "HX-test",
      });
      await call(waPath, { action: "schedule", revision: 2 });
      await runtime.scan();
      const getWA = () => db.marketingDelivery.findFirst({ where: { campaignId: wa.id } });
      for (let i = 0; i < 35 && (await getWA())?.status !== "Accepted"; i++) await sleep(500);
      const tracked = await getWA();
      assert.equal(tracked.status, "Accepted");
      assert.equal(tracked.attempts, 2);
      assert.equal(providerCalls, 2);
      await db.marketingDelivery.update({
        where: { id: tracked.id },
        data: { updatedAt: new Date(Date.now() - 70000) },
      });
      await runtime.track();
      assert.equal((await getWA()).status, "Delivered");
      console.log("PASS simulated WhatsApp rate limiting, retries and delivery tracking");
    } finally {
      process.env.TWILIO_AUTH_TOKEN = "";
      global.fetch = original;
    }
    process.env.MARKETING_SEND_ENABLED = "false";
    process.env.MARKETING_PUBLIC_URL = "";
    await act("complete");
    await act("archive");
    assert.equal((await detail()).status, "Archived");
    assert(await db.notification.count());
    console.log(
      "PASS marketing permissions, transitions, Redis schedule, CRM links, expenses, consent, simulated SMTP, duplicate prevention, unsubscribe, notifications",
    );
    if (process.argv.includes("--browser"))
      await require("./marketing.browser.cjs")({ base, token, other, admin, viewer, plan, call });
  } finally {
    await app.close();
    if (started) {
      const queue = new Queue("marketing-dispatch", {
        prefix: schema,
        connection: { host: "::1", port: 6379 },
      });
      await queue.obliterate({ force: true });
      await queue.close();
      if (/^marketing_test_[a-f0-9]{12}$/.test(schema))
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
