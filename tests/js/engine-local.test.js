const test = require("node:test");
const assert = require("node:assert");
globalThis.self = globalThis;
const E = require("../../public/ext/engine-local.js");
const api = E.TPEngine || E;
const base = { mrp: 20000, profession: "job_holder", guarantor_relation: "friend", customer_age: 30, guarantor_age: 40, tx_1_month: 5000, tx_3_month: 9000, stmt_months_covered: 3 };
const SIDES = [{ tid: "nid.12", kind: "return", key: "nid:guar-sides" }];
const has = (c, tid) => c.reasons.some((r) => r.tid === tid || r.template === tid || r.id === tid);

test("guarantor NID not needed (down payment 50%) -> the extension's 'guarantor NID sides' return is dropped", () => {
  const c = api.buildCase({ ...base, down_payment_pct: 50 }, SIDES, [], {});
  assert.ok(!has(c, "nid.12"));
  assert.ok(c.ignores.some((x) => x.key === "guarantor_nid"));
  assert.equal(c.plan.waived, true);
});
test("customer's own statement (name_mismatch false) at 15% down payment -> guarantor NID return dropped, first-blood ignored", () => {
  const c = api.buildCase({ ...base, down_payment_pct: 15, name_mismatch: false }, SIDES, [], {});
  assert.ok(!has(c, "nid.12"));
  const keys = c.ignores.map((x) => x.key);
  assert.ok(keys.includes("guarantor_nid") && keys.includes("first_blood") && !keys.includes("statement"));
  assert.equal(c.plan.waived, false); assert.equal(c.plan.dp, 15);
});
test("statement not (yet) known to be the customer's, 15% -> guarantor NID sides return is kept", () => {
  const c = api.buildCase({ ...base, down_payment_pct: 15 }, SIDES, [], {});
  assert.ok(has(c, "nid.12"));
  assert.ok(!c.ignores.some((x) => x.key === "guarantor_nid"));
});
