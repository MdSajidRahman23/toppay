// Nagad "Statement of Account" – synthetic data only (no real customer data in tests).
const test = require("node:test"), assert = require("node:assert");
const T = require("../../public/js/statement-core.js");

function build(spec) {
  // spec: [date, time, type, with, drcr, amount]; fee rows are written like the real statement: fee first, then the main row
  let bal = 1000, sl = 0; const lines = [
    "Statement of Account", "SAMPLE CUSTOMER NAME",
    "Statement Generation Date  : 16-Nov-2026 03:06:52 PM", "Statement Period  : 2025-11-16 TO 2026-11-16",
    "Account No.  : 01700000001", "Sl.  Txn Date Time  Txn ID  Txn Type  Txn with  Dr/Cr  Amount  Balance"];
  const f = (n) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  let id = 1000;
  for (const [d, t, type, w, dc, amt, fee] of spec) {
    const tid = "TX" + (id++) + "AB";
    if (fee) { bal -= fee; lines.push(`${++sl}  ${d} ${t}  ${tid}  ${type}-SERVICE_FEE  SYSTEM  DEBIT  ${f(fee)}  ${f(bal)}`); }
    bal += dc === "CREDIT" ? amt : -amt;
    lines.push(`${++sl}  ${d} ${t}  ${tid}  ${type}  ${w}  ${dc}  ${f(amt)}  ${f(bal)}`);
  }
  lines.push("This is a system generated statement and requires no signature", "Contact : info@nagad.com.bd | nagad.com.bd | 16167");
  return lines;
}
const SPEC = [
  ["12-Aug-2026", "08:32:05 PM", "CASH IN", "01711111111", "CREDIT", 305],
  ["14-Aug-2026", "09:00:00 AM", "CASH OUT", "01722222222", "DEBIT", 300, 2.59],
  ["03-Sep-2026", "12:39:46 PM", "TOP UP (VIA USER)", "01733333333", "DEBIT", 20],
  ["02-Oct-2026", "10:10:30 PM", "P2P", "01744444444", "CREDIT", 2500],
  ["03-Oct-2026", "02:34:17 PM", "CASH OUT", "01755555555", "DEBIT", 1500, 5.0],
  ["04-Oct-2026", "04:12:27 PM", "REWARD DISBURSEMENT (ST-CU)", "SYSTEM", "CREDIT", 5],
  ["12-Nov-2026", "11:00:00 AM", "CASH IN", "01766666666", "CREDIT", 9000],   // current-month activity qualifies under the new SOP
];

test("nagad: provider detected, phone numbers are NEVER read as money", () => {
  const lines = build(SPEC);
  const prov = T.detectProvider(lines);
  assert.equal(prov.id, "nagad");
  const r = T.parseRows(lines, [], prov);
  assert.equal(r.rows.length, SPEC.length);                // fee rows are not counted as transactions
  assert.ok(r.rows.every((x) => x.in < 100000 && x.out < 100000));
  const octOut = r.rows.filter((x) => x.date.startsWith("2026-10")).reduce((s, x) => s + x.out, 0);
  assert.equal(octOut, 1500);
});

test("nagad: combined Debit + Credit and current-month-to-date amount are counted", () => {
  const lines = build(SPEC);
  const r = T.parseRows(lines, [], T.detectProvider(lines));
  const s = T.sopCheck(r.rows, "2026-11-16", {}, lines);
  const m = Object.fromEntries(s.months.map((x) => [x.month, x]));
  assert.deepEqual([m["2026-08"].in, m["2026-08"].out], [305, 300]);
  assert.deepEqual([m["2026-09"].in, m["2026-09"].out], [0, 20]);
  assert.deepEqual([m["2026-10"].in, m["2026-10"].out], [2505, 1500]);
  assert.equal(s.best, 9000); // current month qualifies when its combined amount reaches threshold
  assert.ok(s.usedCurrentForBest);
  assert.equal(s.total3Prev, 605 + 20 + 4005);
  assert.equal(s.total3, s.total3Prev + (s.usedCurrentForTotal3 ? s.current.in + s.current.out : 0));
});

test("nagad: genuine statement -> no tamper flag; balance and Sl. checks pass", () => {
  const lines = build(SPEC);
  const a = T.analyze({ lines, structuredRows: [], meta: { producer: "iText Core 7.2.3", creationDate: "D:20261116090652+00'00'", modDate: "D:20261116090652+00'00'", revisions: 1, fontNames: ["Helvetica", "Helvetica-Bold", "Helvetica-BoldOblique"], textChars: 900 }, appDate: "2026-11-16", customerName: "Sample Customer Name", lang: "bn" });
  assert.equal(a.provider.id, "nagad");
  assert.equal(a.balance.broken, 0);
  assert.ok(!a.signals.some((s) => s.tamper), JSON.stringify(a.signals));
  assert.ok(!a.signals.some((s) => s.level === "warn"), JSON.stringify(a.signals));
});

test("nagad: a deleted row is caught (Sl. gap + balance break) and is a tamper flag", () => {
  const lines = build(SPEC);
  const i = lines.findIndex((l) => /TOP UP/.test(l));
  lines.splice(i, 1);
  const a = T.analyze({ lines, structuredRows: [], meta: { producer: "iText Core 7.2.3", creationDate: "D:20261116090652+00'00'", fontNames: ["Helvetica", "Helvetica-Bold"], textChars: 900 }, appDate: "2026-11-16", lang: "bn" });
  assert.ok(a.signals.some((s) => s.tamper && /Sl\./.test(s.text)));
  assert.ok(a.balance.broken >= 1);
});

test("nagad: edited amount breaks the running balance", () => {
  const lines = build(SPEC);
  const i = lines.findIndex((l) => /\bP2P\b/.test(l));
  lines[i] = lines[i].replace("2,500.00", "9,500.00");
  const a = T.analyze({ lines, structuredRows: [], meta: { producer: "iText Core 7.2.3", fontNames: ["Helvetica", "Helvetica-Bold"], textChars: 900 }, appDate: "2026-11-16", lang: "bn" });
  assert.ok(a.balance.broken >= 1);
});

test("nagad: generation time far from PDF creation time = advisory warning only", () => {
  const lines = build(SPEC);
  const a = T.analyze({ lines, structuredRows: [], meta: { producer: "iText Core 7.2.3", creationDate: "D:20261115090652+00'00'", fontNames: ["Helvetica", "Helvetica-Bold"], textChars: 900 }, appDate: "2026-11-16", lang: "bn" });
  const w = a.signals.find((s) => /Generation Date/.test(s.text));
  assert.ok(w && w.level === "warn" && !w.tamper);
});

test("nagad: unparsed row-looking line makes Sl. gap advisory, not a hard flag", () => {
  const lines = build(SPEC);
  const i = lines.findIndex((l) => /TOP UP/.test(l));
  lines[i] = lines[i].replace("DEBIT", "DEBIT  ??");          // line no longer matches the row pattern
  const a = T.analyze({ lines, structuredRows: [], meta: { producer: "iText Core 7.2.3", fontNames: ["Helvetica", "Helvetica-Bold"], textChars: 900 }, appDate: "2026-11-16", lang: "bn" });
  assert.ok(!a.signals.some((s) => s.tamper && /Sl\./.test(s.text)));
});

test("nagad: closing Card Balance must equal the last row balance (advisory)", () => {
  const lines = build(SPEC);
  const last = lines.filter((l) => /\b(DEBIT|CREDIT)\b/.test(l)).pop().trim().split(/\s+/).pop();   // balance of the last row
  const ok = T.analyze({ lines: [...lines, `Card Balance  :  ${last}`], structuredRows: [], meta: {}, appDate: "2026-11-16", customerName: "Sample Customer Name", lang: "en" });
  assert.ok(ok.signals.some((x) => x.level === "ok" && /Closing Card Balance matches/.test(x.text)));
  const bad = T.analyze({ lines: [...lines, "Card Balance  :  7,777.00"], structuredRows: [], meta: {}, appDate: "2026-11-16", customerName: "Sample Customer Name", lang: "en" });
  const w = bad.signals.find((x) => x.level === "warn" && /Card Balance/.test(x.text));
  assert.ok(w && !w.tamper);                                   // advisory only, never a hard flag
});

test("nagad: a row layout we do not recognise never falls into the bKash column parser (phones are not amounts)", () => {
  // no Sl. column -> NAGAD_ROW_RE does not match; structuredRows put the phone number where bKash expects an amount
  const lines = ["Statement of Account", "SAMPLE CUSTOMER NAME", "Statement Generation Date  : 16-Nov-2026 03:06:52 PM", "Account No.  : 01700000001",
    "12-Aug-2026 08:32:05 PM  74OOUUI7  CASH IN  01911111111  CREDIT  500.00  544.70", "nagad.com.bd"];
  const structured = [{ page: 1, y: 700, text: lines[4], parts: [{ x: 72, s: "12-Aug-2026" }, { x: 420, s: "01911111111" }, { x: 560, s: "500.00" }, { x: 600, s: "544.70" }] }];
  const prov = T.detectProvider(lines);
  assert.equal(prov.id, "nagad");
  const r = T.parseRows(lines, structured, prov);
  assert.ok(r.rows.every((x) => x.in < 1e6 && x.out < 1e6));
});

/* Editor fingerprint: genuine Nagad pages are all drawn "Td ... Tj" (iText). A page edited in a PDF editor is
   re-written ("Tm ... TJ"), so one file ends up with two writing styles. Real case: page 1 re-written, pages 2-3 untouched. */
const withOps = (textOps) => T.analyze({ lines: build(SPEC), structuredRows: [], meta: { textOps }, appDate: "2026-11-16", customerName: "Sample Customer Name", lang: "en" });
test("nagad: a page re-written by an editor while other pages are original is a hard tamper flag", () => {
  const a = withOps([{ page: 1, bt: 344, td: 0, tm: 344 }, { page: 2, bt: 395, td: 395, tm: 0 }, { page: 3, bt: 30, td: 30, tm: 0 }]);
  const t = a.signals.find((x) => x.tamper && /re-written by a PDF editor/.test(x.text));
  assert.ok(t && /Page 1 /.test(t.text));
});
test("nagad: pages that are all drawn the original way are fine (no editor flag)", () => {
  const a = withOps([{ page: 1, bt: 327, td: 327, tm: 0 }, { page: 2, bt: 396, td: 396, tm: 0 }, { page: 3, bt: 287, td: 287, tm: 1 }]);
  assert.ok(!a.signals.some((x) => x.tamper && /PDF editor/.test(x.text)));
  assert.ok(a.signals.some((x) => x.level === "ok" && /drawn consistently/.test(x.text)));
});
test("nagad: every page drawn the editor way is only a warning (could be a new generator), not a reject", () => {
  const a = withOps([{ page: 1, bt: 300, td: 0, tm: 300 }, { page: 2, bt: 300, td: 0, tm: 300 }]);
  assert.ok(a.signals.some((x) => x.level === "warn" && !x.tamper && /PDF editor/.test(x.text)));
});
test("nagad: tiny pages (under 20 text blocks) are ignored by the editor check", () => {
  const a = withOps([{ page: 1, bt: 300, td: 300, tm: 0 }, { page: 2, bt: 5, td: 0, tm: 5 }]);
  assert.ok(!a.signals.some((x) => x.tamper && /PDF editor/.test(x.text)));
});
