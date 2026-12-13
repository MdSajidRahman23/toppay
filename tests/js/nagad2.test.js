// Nagad authenticity + ownership checks - synthetic data only.
const test = require("node:test"), assert = require("node:assert");
const T = require("../../public/js/statement-core.js");

function build({ name = "SAMPLE CUSTOMER", acct = "01700000001", footer = true, mfsWith = null, pages = 3 } = {}) {
  const f = (n) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const L = ["Statement of Account", "1 Sample Road", "Statement Generation Date  : 16-Nov-2026 03:06:52 PM"];
  if (name) L.push(name);
  L.push("Statement Period  : 2026-08-01 TO 2026-10-31", `Account No.  : ${acct}`, "Account Type  : CUSTOMER", "Last KYC Status  : CS ACCEPTED",
    "Sl.  Txn Date Time  Txn ID  Txn Type  Txn with  Dr/Cr  Amount  Balance");
  let bal = 100, sl = 0;
  const row = (d, type, w, dc, a) => { bal += dc === "CREDIT" ? a : -a; L.push(`${++sl}  ${d} 10:00:00 AM  76AB${String(sl).padStart(4, "0")}  ${type}  ${w}  ${dc}  ${f(a)}  ${f(bal)}`); };
  row("05-Aug-2026", "CASH IN", "01711111111", "CREDIT", 3000);
  row("06-Aug-2026", "NPSB - MFS TO NAGAD", mfsWith || acct, "CREDIT", 200);
  row("07-Sep-2026", "CASH OUT", "01722222222", "DEBIT", 1000);
  row("08-Oct-2026", "NPSB - MFS TO NAGAD", mfsWith || acct, "CREDIT", 300);
  for (let p = 1; p <= pages; p++) if (footer) L.push("Contact : info@nagad.com.bd | 16167", `Page ${p} of ${pages}`);
  return L;
}
const META = (extra) => Object.assign({ producer: "iText Core 7.2.3", creationDate: "D:20261116090652+00'00'", fontNames: ["Helvetica", "Helvetica-Bold"], textChars: 900, pages: 3 }, extra);
const run = (lines, extra) => T.analyze(Object.assign({ lines, structuredRows: [], meta: META(), appDate: "2026-11-16", customerName: "Sample Customer", lang: "bn" }, extra));

test("nagad: genuine -> footers ok, own-number ok, no tamper", () => {
  const a = run(build(), { phones: { customer: "01700000001", guarantor: "01799999999" } });
  assert.ok(!a.signals.some((s) => s.tamper || s.level === "warn"), JSON.stringify(a.signals));
  assert.ok(a.signals.some((s) => /footer ঠিক/.test(s.text)));
  assert.equal(a.accountCheck.status, "customer");
  assert.equal(a.holderCheck.status, "ok_customer");
});

test("nagad: footer 'Page 2 of' (total missing) -> hard tamper flag", () => {
  const L = build().map((l) => (l === "Page 2 of 3" ? "Page 2 of " : l));
  const a = run(L);
  assert.ok(a.signals.some((s) => s.tamper && /footer/.test(s.text)));
});

test("nagad: footer total that differs from the real page count -> tamper", () => {
  const a = run(build({ pages: 4 }), {});   // PDF really has 3 pages but footers say 'of 4'
  assert.ok(a.signals.some((s) => s.tamper && /footer/.test(s.text)));
});

test("nagad: MFS TO NAGAD with a foreign number -> advisory warning (no tamper)", () => {
  const a = run(build({ mfsWith: "01318140972" }));
  const w = a.signals.find((s) => /MFS TO NAGAD/.test(s.text));
  assert.ok(w && w.level === "warn" && !w.tamper);
});

test("nagad: account no. must be customer's or guarantor's number (no holder name on the statement)", () => {
  const ok1 = run(build({ name: "" }), { phones: { customer: "+8801700000001", guarantor: "" } });
  assert.equal(ok1.accountCheck.status, "customer");
  const ok2 = run(build({ name: "" }), { phones: { customer: "01711111111", guarantor: "01700000001" } });
  assert.equal(ok2.accountCheck.status, "guarantor");
  const bad = run(build({ name: "" }), { phones: { customer: "01711111111", guarantor: "01722222222" } });
  assert.equal(bad.accountCheck.ok, false);
  assert.equal(bad.accountCheck.returnTid, "stm.29");
  const none = run(build({ name: "" }), {});
  assert.equal(none.accountCheck.ok, null);          // phones unknown -> not compared, no return
  assert.equal(none.accountCheck.returnTid, null);
});

test("nagad: statement in the CUSTOMER's name -> the account no. must be the customer's own number (stm.31)", () => {
  const ok = run(build(), { phones: { customer: "01700000001", guarantor: "01722222222" } });
  assert.equal(ok.holderCheck.status, "ok_customer");
  assert.equal(ok.accountCheck.status, "customer");
  assert.equal(ok.accountCheck.returnTid, null);
  const guarNo = run(build(), { phones: { customer: "01711111111", guarantor: "01700000001" } });   // customer's name, guarantor's number
  assert.equal(guarNo.accountCheck.ok, false);
  assert.equal(guarNo.accountCheck.returnTid, "stm.31");
  const other = run(build(), { phones: { customer: "01711111111", guarantor: "01722222222" } });
  assert.equal(other.accountCheck.returnTid, "stm.31");
});

test("nagad: statement without an account-holder name -> RETURN stm.19", () => {
  const a = run(build({ name: "" }));
  assert.equal(a.holderCheck.status, "return_name_missing");
  assert.equal(a.holderCheck.returnTid, "stm.19");
});

test("bKash / bank without a name is NOT turned into stm.19", () => {
  const h = T.evaluateHolder(null, "Sample", "", "", { id: "bkash" }, null, "bn", { nagadHeaderSeen: false });
  assert.equal(h.status, "unknown");
  assert.equal(h.returnTid, undefined);
});
