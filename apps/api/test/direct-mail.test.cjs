const assert = require("node:assert/strict");
const test = require("node:test");
const { MailService } = require("../dist/mail/mail.service");

test("direct email sends only for an explicit send and rolls back on SMTP failure", async () => {
  const sent = [];
  const saved = [];
  const prisma = {
    customer: { findUnique: async () => null },
    $transaction: async (run) => {
      const row = await run({ activity: {
        create: async ({ data }) => data,
        updateManyAndReturn: async () => [],
      } });
      saved.push(row);
      return row;
    },
  };
  const smtp = {
    deliveryProblem: async () => undefined,
    send: async (...args) => sent.push(args),
  };
  const excluded = new Set();
  const service = new MailService(prisma, {}, smtp, { excludedEmails: async () => excluded });
  const user = { id: "owner", name: "Test" };
  const input = { address: "test@example.com", subject: "Hello", body: "Example", action: "send" };
  await service.save(user, { ...input, action: "draft" });
  await assert.rejects(service.save(user, input, "unknown"), /Draft not found/);
  excluded.add(input.address);
  await assert.rejects(service.save(user, input), /opted out/);
  excluded.clear();
  assert.equal(sent.length, 0);
  assert.equal((await service.save(user, input)).folder, "sent");
  assert.deepEqual(sent, [[input.address, input.subject, input.body]]);
  smtp.send = async () => { throw Error("rejected"); };
  await assert.rejects(service.save(user, input), /Could not confirm/);
  assert.equal(saved.length, 2);
});

test("quotation messages keep the edited subject and commit the quote and deal only on successful send", async () => {
  const quote = { id: "q", number: "Q-01", currency: "INR", dealId: "deal",
    lines: [{ quantity: "2", unitPrice: "100", discount: "10", tax: "10" }] };
  const commits = [];
  const prisma = {
    customer: { findUnique: async () => null },
    $transaction: async (run) => {
      const changes = {};
      const result = await run({
        $queryRaw: async () => [quote],
        quote: { update: async ({ data }) => { changes.quote = data; } },
        deal: { updateMany: async ({ data }) => { changes.deal = data; } },
        activity: { create: async ({ data }) => { changes.activity = data; return data; } },
      });
      commits.push(changes);
      return result;
    },
  };
  const smtp = { deliveryProblem: async () => undefined, send: async () => { throw Error("rejected"); } };
  const service = new MailService(prisma, {}, smtp, { excludedEmails: async () => new Set() });
  const user = { id: "owner", name: "Test" };
  const input = { quoteId: "q", quoteTotal: "INR:19800", address: "test@example.com", subject: "Updated offer", body: "Example", action: "send" };
  const draft = await service.save(user, { ...input, action: "draft" });
  assert.equal(draft.quoteId, "q");
  assert.equal(commits[0].quote, undefined);
  await assert.rejects(service.save(user, { ...input, quoteTotal: "INR:20000" }), /value changed/);
  await assert.rejects(service.save(user, input), /Could not confirm/);
  assert.equal(commits.length, 1);
  smtp.send = async (_, subject) => assert.equal(subject, input.subject);
  const sent = await service.save(user, input);
  assert.equal(sent.subject, input.subject);
  assert.equal(commits[1].quote.status, "Sent");
  assert.ok(commits[1].quote.sentAt instanceof Date);
  assert.equal(commits[1].deal.value, 198);
  assert.equal(commits[1].activity.href, "/deals/deal");
  assert.match(commits[1].activity.emailDetails.quoteSummary, /Q-01 .*198/);
});
