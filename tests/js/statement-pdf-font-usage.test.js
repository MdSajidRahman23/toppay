const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

function loadPdfModule() {
  const source = fs.readFileSync(path.join(__dirname, "../../public/js/statement-pdf.js"), "utf8");
  const names = {
    "font-bold": "VHGVDA+Roboto-Bold",
    "font-regular": "UYYMAM+Roboto-Regular",
    "font-helvetica": "Helvetica",
  };
  const items = [
    { str: "bKash Statement", fontName: "font-bold", transform: [1, 0, 0, 1, 243.46, 738.21], height: 14 },
    { str: "01967080738", fontName: "font-regular", transform: [1, 0, 0, 1, 30, 693.92], height: 9 },
    { str: "www.bkash.com", fontName: "font-helvetica", transform: [1, 0, 0, 1, 506.77, 792.27], height: 8 },
  ];
  const page = {
    commonObjs: { get: (id) => names[id] ? { name: names[id] } : null },
    objs: { get: () => null },
    getTextContent: async () => ({ items }),
    getOperatorList: async () => ({ fnArray: [] }),
  };
  const doc = { numPages: 1, getPage: async () => page, getMetadata: async () => ({ info: { Producer: "OpenPDF", Creator: "bKash Limited" } }) };
  const pdfjsLib = {
    GlobalWorkerOptions: {},
    OPS: { paintImageXObject: 1, paintInlineImageXObject: 2, paintJpegXObject: 3, beginText: 4, moveText: 5, setTextMatrix: 6 },
    getDocument: () => ({ promise: Promise.resolve(doc) }),
  };
  const context = { pdfjsLib, TextDecoder, Uint8Array, Set, Map, Promise, Math, Number, String, Array, Object, Boolean, Error };
  context.self = context;
  vm.runInNewContext(source, context, { filename: "statement-pdf.js" });
  return context.TPStmtPdf;
}

test("PDF.js extraction records page-wise font use, sample text, coordinates and size", async () => {
  const mod = loadPdfModule();
  const raw = Buffer.from("%PDF-1.7 /BaseFont /VHGVDA+Roboto-Bold /BaseFont /UYYMAM+Roboto-Regular /BaseFont /Helvetica", "latin1");
  const input = Uint8Array.from(raw).buffer;
  const result = await mod.extract(input, []);
  assert.equal(result.meta.fontUsageByPage.length, 1);
  const fonts = result.meta.fontUsageByPage[0].fonts;
  assert.equal(fonts.length, 3);
  const bold = fonts.find((x) => x.fontName === "VHGVDA+Roboto-Bold");
  const regular = fonts.find((x) => x.fontName === "UYYMAM+Roboto-Regular");
  const helvetica = fonts.find((x) => x.fontName === "Helvetica");
  assert.equal(bold.textItems, 1);
  assert.deepEqual({ text: bold.samples[0].text, x: bold.samples[0].x, y: bold.samples[0].y, size: bold.samples[0].size },
    { text: "bKash Statement", x: 243.46, y: 738.21, size: 14 });
  assert.equal(regular.samples[0].text, "01967080738");
  assert.equal(helvetica.samples[0].text, "www.bkash.com");
});
