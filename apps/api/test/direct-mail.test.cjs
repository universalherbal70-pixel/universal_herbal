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
