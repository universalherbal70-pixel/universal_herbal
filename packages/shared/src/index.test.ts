import assert from "node:assert/strict";
import test from "node:test";
import {
  clamp,
  currency,
  initialsOf,
  movementLabel,
  number,
  percentageChange,
  percent,
  stockHealthOf,
  taxRate,
  timeAgo,
} from "./index.ts";

test("currency formats INR and compact lakh/crore values", () => {
  assert.match(currency(1500), /1,500/);
  assert.equal(currency(150_000, true), "₹1.50L");
  assert.equal(currency(12_500_000, true), "₹1.25Cr");
  assert.equal(currency(2_500, true), "₹2.5K");
});

test("number, percent and initials helpers are stable", () => {
  assert.equal(number(125_000), "1,25,000");
  assert.equal(percent(12.345), "+12.3%");
  assert.equal(percent(-4.2), "-4.2%");
  assert.equal(initialsOf("Test User"), "TU");
  assert.equal(initialsOf("Meera"), "M");
  assert.equal(initialsOf("  "), "");
});

test("timeAgo handles minutes, hours, days and older dates", () => {
  const now = new Date("2026-11-16T09:30:00+05:30");
  assert.equal(timeAgo(new Date(now.getTime() - 20_000), now), "just now");
  assert.equal(timeAgo(new Date(now.getTime() - 12 * 60_000), now), "12m ago");
  assert.equal(timeAgo(new Date(now.getTime() - 5 * 3_600_000), now), "5h ago");
  assert.equal(timeAgo(new Date(now.getTime() - 3 * 86_400_000), now), "3d ago");
  assert.match(timeAgo(new Date("2026-10-01T09:00:00+05:30"), now), /2026/);
});

test("stock health respects reorder thresholds", () => {
  assert.equal(stockHealthOf(0, 20), "out");
  assert.equal(stockHealthOf(10, 20), "critical");
  assert.equal(stockHealthOf(20, 20), "low");
  assert.equal(stockHealthOf(21, 20), "healthy");
});

test("percentage change and clamping handle edge cases", () => {
  assert.equal(percentageChange(120, 100), 20);
  assert.equal(percentageChange(80, 100), -20);
  assert.equal(percentageChange(10, 0), 100);
  assert.equal(percentageChange(0, 0), 0);
  assert.equal(clamp(12, 0, 10), 10);
  assert.equal(clamp(-4, 0, 10), 0);
});

test("movement labels and tax constants match the demo rules", () => {
  assert.equal(movementLabel("in"), "Stock in");
  assert.equal(movementLabel("out"), "Stock out");
  assert.equal(movementLabel("adjust"), "Adjustment");
  assert.equal(taxRate, 0.05);
});
