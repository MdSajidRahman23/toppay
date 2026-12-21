/* statement-pdf.js - reads a PDF with pdf.js IN THE BROWSER and returns {lines, structuredRows, meta}. Nothing is uploaded. */
(function (root) {
  "use strict";

  function setup() {
    const lib = root.pdfjsLib;
    if (!lib) throw new Error("pdf.js লোড হয়নি");
    if (!lib.GlobalWorkerOptions.workerSrc) lib.GlobalWorkerOptions.workerSrc = "vendor/pdfjs/pdf.worker.min.js";
    return lib;
  }

  function itemsToRows(items, tol) {
    const rows = [];
    let lastValidY = null;
    let seqX = 1000;
    items.forEach((it) => {
      if (!it.str || !it.str.trim()) return;
      let y = it.transform[5], x = it.transform[4];
      if (x === 0 && y === 0 && lastValidY !== null) {
        y = lastValidY;
        x = ++seqX;
      } else {
        lastValidY = y;
        seqX = Math.max(1000, x + 100);
      }
      let row = rows.find((r) => Math.abs(r.y - y) <= tol);
      if (!row) { row = { y, parts: [] }; rows.push(row); }
      row.parts.push({ x, s: it.str, fontName: it.fontName || "" });
    });
    rows.sort((a, b) => b.y - a.y);
    rows.forEach((r) => r.parts.sort((a, b) => a.x - b.x));
    return rows;
  }

  function rowsToLines(rows) {
    return rows.map((r) => r.parts.map((p) => p.s).join("  ").replace(/\s{3,}/g, "  ").trim());
  }

  function countRevisions(bytes) {
    let n = 0;
    for (let i = 0; i <= bytes.length - 5; i++) {
      if (bytes[i] === 0x25 && bytes[i + 1] === 0x25 && bytes[i + 2] === 0x45 && bytes[i + 3] === 0x4f && bytes[i + 4] === 0x46) n++;
    }
    return n;
  }

  async function openWithPasswords(lib, bytes, passwords) {
    const tries = [""];
    const seenPw = new Set([""]);
    passwords.filter(Boolean).forEach((raw) => {
      const d = String(raw).replace(/\D/g, "");
      const variants = [String(raw).trim(), d];
      if (d.startsWith("8801") && d.length === 13) variants.push(d.slice(2), d.slice(3), "+" + d);
      if (d.startsWith("01") && d.length === 11) variants.push(d.slice(1), "880" + d.slice(1), "+880" + d.slice(1));
      if (d.startsWith("1") && d.length === 10) variants.push("0" + d, "880" + d);
      variants.forEach((v) => { if (v && !seenPw.has(v)) { seenPw.add(v); tries.push(v); } });
    });
    let needed = false;
    for (const pw of tries) {
      try {
        const task = lib.getDocument({ data: bytes.slice(), password: pw, isEvalSupported: false });
        return { doc: await task.promise, used: pw };
      } catch (e) {
        if (e && (e.name === "PasswordException" || e.code === 1 || e.code === 2)) { needed = true; continue; }
        throw e;
      }
    }
    const err = new Error(needed ? "PDF-এ password আছে এবং দেওয়া password মেলেনি।" : "PDF খোলা যায়নি।");
    err.passwordFailed = needed;
    throw err;
  }

  function extractRawBaseFonts(bytes) {
    const found = new Set();
    try {
      const latin = new TextDecoder("latin1").decode(bytes);
      const re = /\/(?:BaseFont|FontName)\s*\/([A-Za-z0-9_+.-]+)/g;
      let m;
      while ((m = re.exec(latin))) {
        const fn = m[1].trim();
        if (fn && !/^g_d\d+_f\d+$/i.test(fn)) found.add(fn);
      }
    } catch { /* optional */ }
    return found;
  }

  function resolveFontObjectName(page, fontId) {
    const pools = [page && page.commonObjs, page && page.objs];
    for (const pool of pools) {
      if (!pool || typeof pool.get !== "function") continue;
      try {
        const fo = pool.get(fontId);
        if (!fo) continue;
        const cands = [fo.name, fo.fallbackName, fo.loadedName];
        for (const cand of cands) {
          const s = String(cand || "").replace(/^\//, "").trim();
          if (s && !/^g_d\d+_f\d+$/i.test(s)) return s;
        }
      } catch { /* not resolved yet */ }
    }
    return "";
  }

  async function extract(buffer, passwords) {
    const lib = setup();
    const bytes = new Uint8Array(buffer);
    const { doc, used } = await openWithPasswords(lib, bytes, passwords || []);
    const lines = [];
    const structuredRows = [];
    let images = 0, chars = 0;
    const fontIds = new Set();
    const realFonts = extractRawBaseFonts(bytes);
    const textOps = []; // per page operator diagnostics
    const textItemsByPage = [];
    const fontNamesByPage = [];
    const fontUsageByPage = [];

    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      try {
        const ops = await page.getOperatorList();
        const O = lib.OPS;
        let bt = 0, td = 0, tm = 0;
        ops.fnArray.forEach((f) => {
          if (f === O.paintImageXObject || f === O.paintInlineImageXObject || f === O.paintJpegXObject) images++;
          else if (f === O.beginText) bt++;
          else if (f === O.moveText) td++;
          else if (f === O.setTextMatrix) tm++;
        });
        textOps.push({ page: p, bt, td, tm });
      } catch { /* optional */ }

      textItemsByPage.push(tc.items.filter((it) => it.str && it.str.trim()).length);
      const pageFonts = new Set();
      const pageUsage = new Map();
      tc.items.forEach((it) => {
        const text = String(it.str || "").trim();
        chars += text.length;
        if (it.fontName) {
          fontIds.add(it.fontName);
          const resolved = resolveFontObjectName(page, it.fontName);
          const fontName = resolved || String(it.fontName);
          if (resolved) realFonts.add(resolved);
          pageFonts.add(fontName);

          // Keep a compact local-only map of where each font actually renders text.
          // This is diagnostic evidence; it is never sent to the server.
          if (text && !/^g_d\d+_f\d+$/i.test(fontName)) {
            let entry = pageUsage.get(fontName);
            if (!entry) {
              entry = { fontName, textItems: 0, samples: [] };
              pageUsage.set(fontName, entry);
            }
            entry.textItems += 1;
            if (entry.samples.length < 3) {
              const tr = Array.isArray(it.transform) ? it.transform : [];
              const num = (v) => Number.isFinite(Number(v)) ? Number(v) : null;
              const round = (v) => v === null ? null : Math.round(v * 100) / 100;
              entry.samples.push({
                text: text.slice(0, 90),
                x: round(num(tr[4])),
                y: round(num(tr[5])),
                size: round(num(it.height)),
              });
            }
          }
        }
      });

      fontNamesByPage.push([...pageFonts]);
      fontUsageByPage.push({ page: p, fonts: [...pageUsage.values()] });
      const pageRows = itemsToRows(tc.items, 2.8);
      pageRows.forEach((r) => {
        structuredRows.push({
          page: p,
          y: r.y,
          parts: r.parts.map((pt) => ({ x: pt.x, s: pt.s, fontName: pt.fontName || "" })),
          text: r.parts.map((pt) => pt.s).join("  ").replace(/\s{3,}/g, "  ").trim(),
        });
      });
      lines.push(...rowsToLines(pageRows));
    }

    let info = {};
    try { info = (await doc.getMetadata()).info || {}; } catch { /* no metadata */ }
    const meta = {
      producer: info.Producer || "",
      creator: info.Creator || "",
      author: info.Author || "",
      title: info.Title || "",
      creationDate: info.CreationDate || "",
      modDate: info.ModDate || "",
      revisions: countRevisions(bytes),
      pages: doc.numPages,
      images,
      fonts: fontIds.size,
      fontNames: [...realFonts],
      textOps,
      textItemsByPage,
      fontNamesByPage,
      fontUsageByPage,
      textChars: chars,
      unlockedWith: used || "",
      isEncrypted: Boolean(used),
    };
    return { lines, structuredRows, meta, pages: doc.numPages };
  }

  /* ocr.js calls this name; returns unlockedWith at top level too (used for the OCR fallback getDocument). */
  async function extractPdfWithPasswords(buffer, passwords) {
    const r = await extract(buffer, passwords);
    r.unlockedWith = (r.meta && r.meta.unlockedWith) || "";
    return r;
  }

  root.TPStmtPdf = { extract, extractPdfWithPasswords, itemsToRows, countRevisions };
  if (typeof module === "object" && module.exports) module.exports = root.TPStmtPdf;
})(typeof self !== "undefined" ? self : this);
