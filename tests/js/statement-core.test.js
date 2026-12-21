const test = require("node:test"), assert = require("node:assert");
const T = require("../../public/js/statement-core.js");

test("name matching: titles, order, spelling, Bangla, initials", () => {
  assert.equal(T.nameMatch("MD. FOKRUL HASAN", "Fokrul Hasan").level, "match");
  assert.equal(T.nameMatch("Hasan Fokrul", "MD FOKRUL HASAN").level, "match");
  // Rule (Nov 2026): at most 1 letter may differ in total; 2+ letters = mismatch
  assert.equal(T.nameMatch("Mohammad Rahman", "Muhammad Rahaman").level, "mismatch");
  assert.equal(T.nameMatch("Mohammad Rahman", "Mohammad Rahmen").level, "match");
  assert.equal(T.nameMatch("মোঃ করিম", "Karim").level, "match");
  assert.equal(T.nameMatch("Rahim Uddin", "Karim Hossain").level, "mismatch");
  assert.equal(T.nameMatch("F. Hasan", "Fokrul Hasan").level, "mismatch"); // initial only no longer passes
  assert.equal(T.nameMatch("", "X").ok, false);
});

test("amounts and dates", () => {
  assert.equal(T.parseAmount("1,234.50"), 1234.5);
  assert.equal(T.parseAmount("abc"), null);
  assert.equal(T.findDate("05/08/2026 10:30 AM Cash In").date, "2026-08-05");
  assert.equal(T.findDate("2026-08-05 x").date, "2026-08-05");
  assert.equal(T.findDate("5 Aug 2026 x").date, "2026-08-05");
  assert.equal(T.findDate("31/02/2026"), null);
});

const LINES = [
  "bKash Account Statement", "Account Name: MD. FOKRUL HASAN",
  "05/08/2026  Cash In from agent  3,000.00  4,000.00",
  "20/08/2026  Send Money to 01711  1,000.00  3,000.00",
  "03/09/2026  Cash In Salary  2,500.00  5,500.00",
  "18/09/2026  Payment shop  500.00  5,000.00",
  "02/10/2026  Cash In deposit  1,950.00  6,950.00",
  "15/10/2026  Cash Out agent  800.00  6,150.00",
  "12/11/2026  Cash In late  9,000.00  15,150.00",
];

test("rows, direction from balance, SOP month rule (days before the application are counted)", () => {
  const { rows } = T.parseRows(LINES);
  assert.equal(rows.length, 7);
  const s = T.sopCheck(rows, "2026-11-15", {}, ["Statement Period: 01 Aug 2026 to 31 Oct 2026"]);
  assert.deepEqual(s.months.map((m) => m.month), ["2026-08", "2026-09", "2026-10"]);
  assert.equal(s.months[0].in, 3000);
  assert.equal(s.best, 4000);            // Nov 2026 rule: Debit + Credit (cash-in + cash-out) of the month are added
  assert.equal(s.total3Prev, 3000 + 1000 + 2500 + 500 + 1950 + 800);
  assert.ok(s.passMin); assert.equal(Object.prototype.hasOwnProperty.call(s, "passFast"), false);
  assert.equal(s.covered, 3);
});

test("tolerance: 1,940 passes and 1,900 fails; no Fast-Track tier", () => {
  const mk = (v) => [{ date: "2026-09-01", in: v, out: 0, balance: null }];
  const period = ["Statement Period: 01 Sep 2026 to 30 Sep 2026"];
  assert.ok(T.sopCheck(mk(1940), "2026-11-15", {}, period).passMin);
  assert.ok(!T.sopCheck(mk(1900), "2026-11-15", {}, period).passMin);
  assert.equal(Object.prototype.hasOwnProperty.call(T.sopCheck(mk(5940), "2026-11-15", {}, period), "passFast"), false);
});

test("owner rule (13 Dec): the days right before the application ARE counted", () => {
  const rows = [{ date: "2026-10-28", in: 5000, out: 0, balance: null }, { date: "2026-10-20", in: 100, out: 0, balance: null }];
  assert.equal(T.sopCheck(rows, "2026-11-03", {}, ["Statement Period: 01 Oct 2026 to 31 Oct 2026"]).best, 5100);     // nothing is excluded any more
});

test("current month-to-date qualifies when it independently reaches the combined threshold", () => {
  const rows = [{ date: "2026-09-10", in: 1500, out: 0, balance: null }, { date: "2026-11-02", in: 2500, out: 0, balance: null }];
  const a = T.sopCheck(rows, "2026-11-03", {}, ["Statement Period: 01 Sep 2026 to 03 Nov 2026"]);
  assert.equal(a.best, 2500); assert.ok(a.usedCurrentForBest); assert.ok(a.passMin);
  const enough = [{ date: "2026-10-10", in: 2500, out: 0, balance: null }, { date: "2026-11-02", in: 9000, out: 0, balance: null }];
  const b = T.sopCheck(enough, "2026-11-03", {}, ["Statement Period: 01 Oct 2026 to 03 Nov 2026"]);
  assert.equal(b.best, 9000); assert.ok(b.usedCurrentForBest); // a qualifying current month is considered even when a prior month also qualifies
  const none = [{ date: "2026-09-10", in: 500, out: 0, balance: null }, { date: "2026-11-02", in: 600, out: 0, balance: null }];
  const c = T.sopCheck(none, "2026-11-03", {}, ["Statement Period: 01 Sep 2026 to 03 Nov 2026"]);
  assert.ok(!c.passMin); // current month remains below 2,000 threshold minus tolerance
});

test("balance arithmetic detects an altered balance", () => {
  const ok = T.balanceCheck(T.parseRows(LINES).rows);
  assert.equal(ok.broken, 0);
  const bad = LINES.slice(); bad[5] = "18/09/2026  Payment shop  500.00  5,777.00";
  const b = T.balanceCheck(T.parseRows(bad).rows);
  assert.ok(b.broken >= 1);
});

test("authenticity signals", () => {
  const BK = { id: "bkash", verified: true, fullCheck: true };
  const s = T.signals({ producer: "Sejda PDF Editor", creationDate: "D:20261001100000", modDate: "D:20261005100000", revisions: 2 }, [], null, BK);
  assert.ok(s.filter((x) => x.level === "warn").length >= 3);
  const g = T.signals({ producer: "iText bKash", revisions: 1 }, [], null, BK);
  assert.equal(g.filter((x) => x.level === "warn").length, 0);
});

test("analyze end to end + holder name", () => {
  const a = T.analyze({ lines: LINES, meta: {}, customerName: "Fokrul Hasan", appDate: "2026-11-15" });
  assert.equal(a.holder, "MD. FOKRUL HASAN");
  assert.equal(a.name.level, "match");
  assert.equal(a.provider.id, "bkash");
  assert.equal(a.provider.verified, true); // bKash/Nagad = full authenticity check
});

/* Overview Total In / Total Out vs the rows: a difference is a WARNING that says where it differs - never a reject.
   (Genuine statements can differ: a row the reader missed, fee / cashback counted another way.) */
const OV_ROWS = [{ date: "2026-09-01", in: 60, out: 0, charge: 0, balance: 60 }, { date: "2026-09-02", in: 30, out: 0, charge: 0, balance: 90 },
  { date: "2026-09-03", in: 0, out: 40, charge: 1, balance: 49 }];
const OV_INTEG = { duplicates: [], outOfPeriod: [], chronoBreaks: 0, invalidIds: [], totalTrxIds: 0, uniqueTrxIds: 0, missingFee: [] };
const ovSignals = (ovIn, ovOut, lang = "en") => T.signals({ fontNames: [] }, OV_ROWS, { checked: 3, broken: 0 }, { id: "bkash" },
  { overviewIn: ovIn, overviewOut: ovOut, isBkashLayout: true }, lang, OV_INTEG).filter((x) => /Overview|Total In|Total Out/.test(x.text));

test("overview totals that match (Out may include the fee column) -> ok", () => {
  const s = ovSignals(90, 41);
  assert.equal(s.length, 1);
  assert.equal(s[0].level, "ok");
});
test("overview totals that differ -> located warning, NOT a tamper / reject", () => {
  const s = ovSignals(100, 41);
  assert.equal(s.length, 1);
  assert.equal(s[0].level, "warn");
  assert.ok(!s[0].tamper);                                   // never auto-rejects
  assert.match(s[0].text, /Total In: Overview ৳100\.00 vs rows ৳90\.00/);
  assert.match(s[0].text, /NOT a reject/);
  const o = ovSignals(90, 60);
  assert.match(o[0].text, /Total Out: Overview ৳60\.00 vs rows ৳41\.00/);
  assert.ok(!o[0].tamper);
});
test("overview mismatch names a double-counted row when one row explains the difference", () => {
  const s = ovSignals(60, 41);                               // rows say 90 but Overview says 60: the 30 row may be extra
  assert.match(s[0].text, /a row of ৳30\.00 dated 2026-09-02 may be counted twice/);
  const bn = ovSignals(100, 41, "bn");
  assert.match(bn[0].text, /reject নয়/);
});


/* Provider detection must come from the HEADER / PDF maker, never from words inside transaction rows.
   Real case (15 Dec): a genuine bKash statement has rows like "MFS Transfer (NPSB) ... / TRX ID: ... / Nagad"; the old code saw
   "Nagad" in the first 18 lines, called it a Nagad statement and rejected it (Nagad font rule) as fake. */
const BKASH_HEAD = ["bKash Statement", "Md.Shamim Akter Shohel", "bKash Account Number: 01818517821", "User Type: Customer",
  "Statement Period: 01 Sep 2026 to 30 Nov 2026", "Issue Date: 15 Dec 2026 09:28 PM", "Overview", "Total Out: 47,968.21", "Total In: 47,926.00",
  "Date & Time  Transaction Type  Transaction Details  Out  In  Charge/Fee  Balance"];
const BKASH_ROWS = ["01-Sep-26 08:44:30 PM  Card to bKash  TRX ID: DI112PNXHV / My card one  500.00  545.01",
  "01-Sep-26 09:23:13 PM  MFS Transfer (NPSB)  01810189718 / TRX ID: DI182RGHSI / Nagad  520.00  -4.42  20.59",
  "01-Sep-26 10:50:40 PM  Card to bKash  TRX ID: DI152UUKCB / My card one  500.00  520.59",
  "01-Sep-26 10:51:40 PM  MFS Transfer (NPSB)  01810189718 / TRX ID: DI132UVLCR / Nagad  500.00  -4.25  16.34",
  "05-Sep-26 03:02:17 PM  Send Money  01893568850 / TRX ID: DI506RQ04C  1,000.00  1,016.34"];
test("a bKash statement whose rows mention Nagad is still a bKash statement", () => {
  assert.equal(T.detectProvider([...BKASH_HEAD, ...BKASH_ROWS, "www.bkash.com 16247"]).id, "bkash");
  assert.equal(T.detectProvider([...BKASH_HEAD, ...BKASH_ROWS], { author: "bKash Limited", producer: "OpenPDF 1.3.32" }).id, "bkash");
  assert.equal(T.detectProvider(["Statement of Account", "KEMAL ATATURK AVENUE", ...BKASH_ROWS], { author: "bKash Limited" }).id, "bkash");   // maker alone is enough
});
test("a Nagad statement whose rows mention bKash is still a Nagad statement", () => {
  const nagad = ["Statement of Account", "36 DELTA DAHLIA", "Statement Generation Date  : 16-Nov-2026 03:06:52 PM", "Statement Period  : 2025-11-16 TO 2026-11-16",
    "Account No.  : 01700000000", "Last KYC Status  : CS ACCEPTED", "Sl.  Txn Date Time  Txn ID  Txn Type  Txn with  Dr/Cr  Amount  Balance",
    "1  05-Oct-2026 10:00:00 AM  74AAAAA1  P2P  01700000001  CREDIT  3,000.00  3,050.00 bKash",
    "This is a system generated statement and requires no signature", "Contact : info@nagad.com.bd | nagad.com.bd | 16167"];
  assert.equal(T.detectProvider(nagad, { producer: "iText 7.2.3" }).id, "nagad");
});


/* Real case (17 Dec): MD MEHERAB ALI's "bKash statement" opened with the CUSTOMER's number (01745600635) although the account
   number printed inside is 01759791305. A genuine bKash statement opens only with its own account number -> fake. */
const MEHERAB = ["bKash Statement", "MD MEHERAB ALI", "bKash Account Number: 01759791305", "User Type: Customer",
  "Statement Period: 03 May 2026 to 30 Oct 2026", "Issue Date: 31 Oct 2026 05:11 PM", "Overview", "Total Out: 14,550.65", "Total In: 14,551.00",
  "Date & Time  Transaction Type  Transaction Details  Out  In  Charge/Fee  Balance", "04-May-26 09:16:46 AM  Cash In  01357173202 / TRX ID: DE49S4C8KR  400.00  404.72"];
const meh = (unlockedWith) => T.analyze({ lines: MEHERAB, structuredRows: [], meta: { unlockedWith, author: "bKash Limited", producer: "OpenPDF 1.3.32", fontNames: [] },
  customerName: "Md. Meherab Ali", appDate: "2026-12-17", phones: { customer: "01745600635", guarantor: "01962597804" }, lang: "en" });

test("bKash PDF that opened with a number that is NOT its own account number is a hard tamper flag", () => {
  const a = meh("01745600635");
  assert.equal(a.provider.id, "bkash");
  assert.equal(a.accountNo, "01759791305");
  assert.equal(a.passwordCheck.ok, false);
  const t = a.signals.find((x) => x.tamper && /opened with 01745600635/.test(x.text));
  assert.ok(t && /FAKE/.test(t.text));
});
test("bKash PDF that opened with its own account number is fine", () => {
  const a = meh("01759791305");
  assert.equal(a.passwordCheck.ok, true);
  assert.ok(!a.signals.some((x) => x.tamper && /opened with/.test(x.text)));
  assert.equal(meh("").passwordCheck, null);                   // not locked -> nothing to compare
  assert.equal(meh("+8801759791305").passwordCheck.ok, true);   // any way of writing the same number
});
test("bKash statement in the CUSTOMER's name but account number is not the customer's number -> RETURN stm.31", () => {
  const a = meh("01745600635");
  assert.equal(a.holderCheck.status, "ok_customer");
  assert.equal(a.accountCheck.status, "holder_number_mismatch");
  assert.equal(a.accountCheck.returnTid, "stm.31");
});


test("bKash combined forensic signals recommend review, not automatic tamper", () => {
  const bk = { id: "bkash", verified: true, fullCheck: true };
  const out = T.signals({ producer: "iLovePDF", creator: "bKash Limited", creationDate: "D:20261001100000", modDate: "D:20261005100000", fontNames: ["Arial"], textOps: [{td:1,tm:1},{td:0,tm:0}] }, [], null, bk, {isBkashLayout:true}, "en", null);
  const combined = out.find((x) => x.forensicScore !== undefined);
  assert.ok(combined && combined.reviewRequired);
  assert.notEqual(combined.tamper, true);
});

test("first-blood / spouse statement account can match either application phone", () => {
  const phones = { customer: "01711111111", guarantor: "01822222222" };
  assert.equal(T.checkAccountNumber("01822222222", phones, "en", "ok_guarantor_fb").ok, true);
  assert.equal(T.checkAccountNumber("01711111111", phones, "en", "ok_guarantor_fb").ok, true);
  assert.equal(T.checkAccountNumber("01933333333", phones, "en", "ok_guarantor_fb").returnTid, "stm.31");
  assert.equal(T.checkAccountNumber("01933333333", phones, "en", "return_father_overage").returnTid, "stm.31");
  assert.equal(T.checkAccountNumber("01822222222", phones, "en", "ok_customer").returnTid, "stm.31");
});

test("bKash PDF.js text-layer extraction is informational, not mouse-selection or a fraud signal", () => {
  const rows = [{text:"Date Cash Out Cash In Balance",parts:[{x:10,s:"Date"},{x:200,s:"Cash Out"},{x:260,s:"Cash In"},{x:400,s:"Balance"}]}];
  for (let i=0;i<5;i++) rows.push({text:`0${i+1}-Oct-26 Cash In from agent`,parts:[{x:10,s:`0${i+1}-Oct-26`},{x:190,s:"Cash In from agent"},{x:400,s:"1,000.00"}]});
  const p = T.probeBkashTextLayerRows(rows, {id:"bkash"});
  assert.equal(p.status, "measured"); assert.equal(p.transactionRows, 5); assert.equal(p.extractedInFirstRows, 5);
  const bk = { id: "bkash", verified: true, fullCheck: true };
  const out = T.signals({ producer: "OpenPDF", creator: "bKash Limited", fontNames: ["Roboto-Regular"], textChars: 1200 }, [], null, bk, {isBkashLayout:true}, "en", null, {status:"measured",transactionRows:5,extractedDescriptionRows:5,checkedFirstRows:5,extractedInFirstRows:5});
  const combined = out.find((x) => x.forensicScore !== undefined);
  assert.ok(combined);
  assert.equal(combined.forensicCategories.includes("transaction_description_text_layer_gap"), false);
  assert.ok(combined.textLayerExtraction.note.includes("NOT a fraud signal"));
});


test("calendar coverage counts a completed current month on its last day", () => {
  const rows = [{ date: "2026-11-02", in: 2100, out: 0, balance: null }];
  const a = T.sopCheck(rows, "2026-11-30", {}, ["Statement Period: 01 Nov 2026 to 30 Nov 2026"]);
  assert.equal(a.calendarMonthsCovered, 1);
  assert.equal(a.currentMonthPartial, false);
});

test("current-month partial with sufficient combined amount qualifies; lower amount does not", () => {
  const lines = ["Statement Period: 01 Dec 2026 to 20 Dec 2026"];
  const enough = T.sopCheck([{ date: "2026-12-20", in: 1940, out: 0, balance: null }], "2026-12-20", {}, lines);
  const low = T.sopCheck([{ date: "2026-12-20", in: 1939, out: 0, balance: null }], "2026-12-20", {}, lines);
  assert.equal(enough.currentMonthPartial, true); assert.ok(enough.passMin);
  assert.equal(low.currentMonthPartial, true); assert.ok(!low.passMin);
});

test("standard threshold ignores a high transaction total in a partially covered older month", () => {
  const rows = [
    {date:"2026-09-20", in:2200, out:0, balance:null},
    {date:"2026-10-12", in:700, out:0, balance:null},
    {date:"2026-10-25", in:800, out:0, balance:null},
  ];
  const a = T.sopCheck(rows, "2026-12-21", {}, ["Statement Period: 15 Sep 2026 to 31 Oct 2026"]);
  assert.equal(a.calendarMonthsCovered, 1);
  assert.equal(a.bestEligibleFullMonth, 1500);
  assert.equal(a.best, 1500);
  assert.equal(a.passMin, false);
});

test("standard threshold uses transaction total only from fully covered calendar months", () => {
  const rows = [{date:"2026-10-12", in:1200, out:800, balance:null}];
  const a = T.sopCheck(rows, "2026-12-21", {}, ["Statement Period: 01 Oct 2026 to 31 Oct 2026"]);
  assert.equal(a.calendarMonthsCovered, 1);
  assert.equal(a.best, 2000);
  assert.equal(a.passMin, true);
});

/* bKash strict font allowlist: only prefixed Roboto Regular/Bold and bare Helvetica. */
test("bKash font subset prefix is allowed only on Roboto-Regular and Roboto-Bold", () => {
  const accepted = ["UYYMAM+Roboto-Regular", "VHGVDA+Roboto-Bold", "Roboto-Regular", "Roboto-Bold", "Helvetica"];
  for (const name of accepted) assert.equal(T.parseBkashFontName(name).allowed, true, name);

  const rejected = [
    "AAAAAK+Helvetica",
    "AAAAAK+HelveticaNeue",
    "AAAAAK+HelveticaNeue-Bold",
    "AAAAAK+Bahnschrift",
    "AAAAAK+font0000000030c80f7d",
    "ABCDE+Roboto-Regular",       // prefix must be exactly six uppercase letters
    "abcdef+Roboto-Regular",      // prefix must be uppercase
    "Roboto-Medium",
  ];
  for (const name of rejected) assert.equal(T.parseBkashFontName(name).allowed, false, name);
});

test("bKash approved font set passes and any unknown font is a direct tamper result", () => {
  const good = T.checkBkashFonts({ fontNames: ["UYYMAM+Roboto-Regular", "VHGVDA+Roboto-Bold", "Helvetica"] }, true);
  assert.equal(good.checked, true);
  assert.equal(good.ok, true);
  assert.equal(good.tamper, false);

  const bad = T.checkBkashFonts({ fontNames: ["UYYMAM+Roboto-Regular", "VHGVDA+Roboto-Bold", "Helvetica", "AAAAAK+Bahnschrift"] }, true);
  assert.equal(bad.checked, true);
  assert.equal(bad.ok, false);
  assert.equal(bad.tamper, true);
  assert.deepEqual(bad.invalidFonts, ["AAAAAK+Bahnschrift"]);
});

test("bKash Helvetica must be unprefixed and required Roboto families must exist", () => {
  const prefixedHelvetica = T.checkBkashFonts({ fontNames: ["UYYMAM+Roboto-Regular", "VHGVDA+Roboto-Bold", "ABCDEF+Helvetica"] }, true);
  assert.equal(prefixedHelvetica.ok, false);
  assert.equal(prefixedHelvetica.tamper, true);
  assert.deepEqual(prefixedHelvetica.invalidFonts, ["ABCDEF+Helvetica"]);

  const missingBold = T.checkBkashFonts({ fontNames: ["UYYMAM+Roboto-Regular", "Helvetica"] }, true);
  assert.equal(missingBold.ok, false);
  assert.equal(missingBold.tamper, true);
  assert.deepEqual(missingBold.missingFonts, ["Roboto-Bold"]);
});

test("bKash font direct-reject signal includes page and text placement for unknown fonts", () => {
  const bk = { id: "bkash", verified: true, fullCheck: true };
  const out = T.signals({
    producer: "OpenPDF", creator: "bKash Limited",
    fontNames: ["UYYMAM+Roboto-Regular", "VHGVDA+Roboto-Bold", "Helvetica", "AAAAAK+HelveticaNeue"],
    fontUsageByPage: [{ page: 2, fonts: [{ fontName: "AAAAAK+HelveticaNeue", textItems: 12,
      samples: [{ text: "Send Money", x: 93.2, y: 701.2, size: 7 }] }] }],
  }, [], null, bk, { isBkashLayout: true }, "en", null);
  const fontSignal = out.find((x) => x.code === "bkash_font_mismatch");
  assert.ok(fontSignal);
  assert.equal(fontSignal.tamper, true);
  assert.equal(fontSignal.directReject, true);
  assert.match(fontSignal.text, /Page 2/);
  assert.match(fontSignal.text, /Send Money/);
  assert.match(fontSignal.text, /93\.2, 701\.2/);
});

test("bKash approved font report shows page-wise text use and coordinates", () => {
  const bk = { id: "bkash", verified: true, fullCheck: true };
  const out = T.signals({
    producer: "OpenPDF", creator: "bKash Limited",
    fontNames: ["UYYMAM+Roboto-Regular", "VHGVDA+Roboto-Bold", "Helvetica"],
    fontUsageByPage: [{ page: 1, fonts: [
      { fontName: "VHGVDA+Roboto-Bold", textItems: 16, samples: [{ text: "bKash Statement", x: 243.46, y: 738.21, size: 14 }] },
      { fontName: "UYYMAM+Roboto-Regular", textItems: 149, samples: [{ text: "01967080738", x: 30, y: 693.92, size: 9 }] },
      { fontName: "Helvetica", textItems: 2, samples: [{ text: "www.bkash.com", x: 506.77, y: 792.27, size: 8 }] },
    ] }],
  }, [], null, bk, { isBkashLayout: true }, "en", null);
  const verified = out.find((x) => x.code === "bkash_fonts_ok");
  assert.ok(verified);
  assert.match(verified.text, /Roboto-Bold \[P1:16\]/);
  assert.match(verified.text, /bKash Statement/);
  assert.match(verified.text, /Roboto-Regular \[P1:149\]/);
  assert.match(verified.text, /Helvetica \[P1:2\]/);
});

test("three password-verified REAL bKash reference font profiles pass the strict allowlist", () => {
  const profiles = [
    ["UYYMAM+Roboto-Regular", "VHGVDA+Roboto-Bold", "Helvetica"],
    ["XOKGQG+Roboto-Regular", "YMQMHR+Roboto-Bold", "Helvetica"],
    ["RTLDSY+Roboto-Regular", "QOMCLZ+Roboto-Bold", "Helvetica"],
  ];
  for (const fontNames of profiles) {
    const result = T.checkBkashFonts({ fontNames }, true);
    assert.equal(result.ok, true, fontNames.join(", "));
  }
});

test("known fake reference font deviations trigger direct reject; allowed-font fake samples remain inconclusive", () => {
  const fakeWithSubsetHelvetica = T.checkBkashFonts({ fontNames: [
    "AAAAAK+Roboto-Regular", "AAAAAB+Roboto-Bold", "AAAAAE+Helvetica", "AAAAAL+HelveticaNeue",
  ] }, true);
  assert.equal(fakeWithSubsetHelvetica.tamper, true);
  assert.ok(fakeWithSubsetHelvetica.invalidFonts.includes("AAAAAE+Helvetica"));

  const fakeWithBahnschrift = T.checkBkashFonts({ fontNames: [
    "YLHRJA+Roboto-Regular", "LUMFNS+Roboto-Bold", "Helvetica", "Bahnschrift",
  ] }, true);
  assert.equal(fakeWithBahnschrift.tamper, true);
  assert.deepEqual(fakeWithBahnschrift.invalidFonts, ["Bahnschrift"]);

  // Two labelled-FAKE references contain only allowed font families. Font-only verification
  // must not claim to detect those files; other forensic checks are still required.
  const fakeWithAllowedNames = T.checkBkashFonts({ fontNames: [
    "AAAAFQ+Roboto-Bold", "AAAHBE+Roboto-Regular", "Helvetica",
  ] }, true);
  assert.equal(fakeWithAllowedNames.ok, true);
  assert.equal(fakeWithAllowedNames.tamper, false);
});
