const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const webRoot = path.join(__dirname, "../..");
const read = (rel) => fs.readFileSync(path.join(webRoot, rel), "utf8");

test("Web and Extension route bKash font mismatch to rej.25 direct Reject", () => {
  const webUi = read("public/js/statement-ui.js");
  const extContent = read("public/ext/content.js");
  const extCore = read("public/ext/core.js");

  assert.match(webUi, /code === "bkash_font_mismatch" && x\.tamper === true/);
  assert.match(webUi, /app\.addManual\("rej\.25", "reject"\)/);
  assert.match(extContent, /code === "bkash_font_mismatch" && s\.tamper === true/);
  assert.match(extCore, /if \(st\.stmt_tamper === true\) add\("rej\.25", "reject"/);
});

test("Web Statement Checker and published Extension use identical bKash font engine and PDF extractor", () => {
  const webCore = read("public/js/statement-core.js");
  const extCore = read("public/ext/lib/statement-core.js");
  const webPdf = read("public/js/statement-pdf.js");
  const extPdf = read("public/ext/lib/statement-pdf.js");
  assert.equal(webCore, extCore);
  assert.equal(webPdf, extPdf);
});
