const assert = require("node:assert/strict");
const test = require("node:test");
const { OrdersService } = require("../dist/orders/orders.service");
const { mapOrder } = require("../dist/common/mappers");

function fixture(status) {
  const row = { status, customer: {}, items: [], createdAt: new Date(), expectedAt: new Date(),
    discount: 0, subtotal: 100, tax: 5, shipping: 0 };
  const service = new OrdersService({
    $transaction: run => run({
      order: { findUnique: async () => row, update: async ({ data }) => ({ ...row, ...data, expectedAt: data.expectedAt ?? row.expectedAt }) },
      activity: { create: async () => {} },
    }),
  });
  return { row, service };
}

test("orders progress through packing and courier assignment before delivery", async () => {
  const { row, service } = fixture("packed");
  assert.equal(mapOrder(row).status, "packed");
  assert.equal((await fixture("pending").service.update("1", { status: "confirmed" })).status, "confirmed");
  assert.equal((await fixture("confirmed").service.update("1", { status: "packed" })).status, "packed");
  const result = await service.update("1", { status: "shipped", courierPartner: "DHL" });
  assert.equal(result.status, "shipped");
  assert.equal(result.courierPartner, "DHL");
  assert.equal((await fixture("shipped").service.update("1", { status: "delivered" })).status, "delivered");
});

test("cannot skip packing or ship without a courier", async () => {
  await assert.rejects(fixture("confirmed").service.update("1", { status: "shipped", courierPartner: "DHL" }), /one step/);
  await assert.rejects(fixture("packed").service.update("1", { status: "shipped" }), /courier/);
  await assert.rejects(fixture("packed").service.update("1", { status: "delivered" }), /one step/);
});
