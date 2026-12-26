CREATE TABLE "order_subscriptions" (
  "orderId" TEXT PRIMARY KEY REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "interval" TEXT NOT NULL,
  "nextBillingOn" TEXT NOT NULL
);
