// Ultra-Fast Dual-Mode (Hologram-Safe + Red-Ink) Parallel OCR & Auto-Rotate Barcode/PDF Analyzer
(function filterTesseractNoise() {
  const wrap = (orig) => function (...args) {
    if (args && args.length && typeof args[0] === "string" && args[0].includes("Estimating resolution as")) return;
    return orig.apply(this, args);
  };
  if (typeof console !== "undefined") {
    if (console.warn) console.warn = wrap(console.warn);
    if (console.info) console.info = wrap(console.info);
  }
})();
const POOL_SIZE = 2;
const workers = new Array(POOL_SIZE).fill(null);
const workerBusy = new Array(POOL_SIZE).fill(false);
const waitQueue = [];
const pdfBufCache = new Map();

if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL("lib/pdf.worker.min.js");
}

function createOneWorker() {
  return Tesseract.createWorker("eng", 1, {
    workerPath: chrome.runtime.getURL("lib/worker.min.js"),
    corePath: chrome.runtime.getURL("lib/"),
    langPath: chrome.runtime.getURL("lib"),
    gzip: false,
    workerBlobURL: false
  });
}

function getWorkerSlot(idx) {
  if (!workers[idx]) workers[idx] = createOneWorker();
  return workers[idx];
}

setTimeout(() => { getWorkerSlot(0).catch(() => {}); }, 5);

function acquireWorker() {
  return new Promise((resolve, reject) => {
    const tryGrab = () => {
      for (let i = 0; i < POOL_SIZE; i++) {
        if (!workerBusy[i]) {
          workerBusy[i] = true;
          getWorkerSlot(i).then((w) => resolve({
            worker: w,
            release: () => {
              workerBusy[i] = false;
              if (waitQueue.length) waitQueue.shift()();
            }
          })).catch((err) => {
            workers[i] = null;
            workerBusy[i] = false;
            if (waitQueue.length) waitQueue.shift()();
            reject(err);
          });
          return;
        }
      }
      waitQueue.push(tryGrab);
    };
    tryGrab();
  });
}

function stripResizeQuery(url) {
  try {
    const u = new URL(url);
    if (u.searchParams.has("x-oss-process")) {
      u.searchParams.delete("x-oss-process");
      return u.toString();
    }
  } catch { /* ignore */ }
  return url;
}

function loadRawImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = async () => {
      try {
        const res = await fetch(url, { credentials: "omit" });
        if (res.ok) {
          const blob = await res.blob();
          if (blob.type && blob.type.startsWith("image/")) {
            const bmp = await createImageBitmap(blob);
            return resolve(bmp);
          }
        }
      } catch { /* fallback to background fetch */ }
      try {
        chrome.runtime.sendMessage({ type: "fetchDataUrl", url }, (r) => {
          if (chrome.runtime.lastError || !r || !r.ok || !r.dataUrl) {
            return reject(new Error((r && r.error) || "ছবি লোড হয়নি"));
          }
          const img2 = new Image();
          img2.onload = () => resolve(img2);
          img2.onerror = () => reject(new Error("ছবি ডিকোড করা যায়নি"));
          img2.src = r.dataUrl;
        });
      } catch (e) {
        reject(e);
      }
    };
    img.src = url;
  });
}

async function loadImageElement(url) {
  const fullUrl = stripResizeQuery(url);
  if (fullUrl !== url) {
    try { return await loadRawImage(fullUrl); } catch { /* fallback to original url */ }
  }
  return loadRawImage(url);
}

// Mode A: Standard Luminance Grayscale (Hologram-safe for Smart NIDs)
function enhanceStandardGrayscale(canvas, gamma) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const w = canvas.width, h = canvas.height;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  let lo = 255, hi = 0;
  const x0 = Math.floor(w * 0.1), x1 = Math.floor(w * 0.9);
  const y0 = Math.floor(h * 0.1), y1 = Math.floor(h * 0.9);
  for (let y = y0; y < y1; y += 3) {
    let row = y * w * 4;
    for (let x = x0; x < x1; x += 3) {
      const i = row + x * 4;
      const lum = d[i] * 0.35 + d[i + 1] * 0.5 + d[i + 2] * 0.15;
      if (lum < lo) lo = lum;
      if (lum > hi) hi = lum;
    }
  }
  const span = Math.max(45, hi - lo);
  const g = gamma || 1.35;

  for (let i = 0; i < d.length; i += 4) {
    const lum = d[i] * 0.35 + d[i + 1] * 0.5 + d[i + 2] * 0.15;
    let norm = (lum - lo) / span;
    if (norm < 0) norm = 0;
    else if (norm > 1) norm = 1;
    norm = Math.pow(norm, g);
    const v = norm > 0.68 ? 255 : Math.max(0, Math.min(255, Math.round(norm * 255)));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

// Mode B: Red-Ink Enhancer (Green/Blue channel) for old laminated NIDs
function enhanceRedAndBlackInk(canvas, boost) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const w = canvas.width, h = canvas.height;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  let lo = 255, hi = 0;
  const x0 = Math.floor(w * 0.12), x1 = Math.floor(w * 0.88);
  const y0 = Math.floor(h * 0.12), y1 = Math.floor(h * 0.88);
  for (let y = y0; y < y1; y += 3) {
    let row = y * w * 4;
    for (let x = x0; x < x1; x += 3) {
      const i = row + x * 4;
      const gb = d[i + 1] < d[i + 2] ? d[i + 1] : d[i + 2];
      if (gb < lo) lo = gb;
      if (gb > hi) hi = gb;
    }
  }
  const span = Math.max(40, hi - lo);
  const gamma = boost || 1.5;

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const gb = g < b ? g : b;
    const redExcess = Math.max(0, r - gb);
    const raw = Math.max(0, gb * 0.90 + r * 0.10 - redExcess * 0.45);
    let norm = (raw - lo) / span;
    if (norm < 0) norm = 0;
    else if (norm > 1) norm = 1;
    norm = Math.pow(norm, gamma);
    const v = norm > 0.64 ? 255 : Math.max(0, Math.min(255, Math.round(norm * 255)));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

// Mode C: Integral-Image Adaptive Thresholding (handles uneven shadows & glare on NID cards)
function enhanceAdaptiveLocal(canvas) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const w = canvas.width, h = canvas.height;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const gray = new Float32Array(w * h);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    gray[p] = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
  }

  const integral = new Float64Array((w + 1) * (h + 1));
  for (let y = 1; y <= h; y++) {
    let rowSum = 0;
    for (let x = 1; x <= w; x++) {
      rowSum += gray[(y - 1) * w + (x - 1)];
      integral[y * (w + 1) + x] = integral[(y - 1) * (w + 1) + x] + rowSum;
    }
  }

  const radius = Math.max(12, Math.floor(w / 48));
  const t = 0.14;
  for (let y = 0; y < h; y++) {
    const y1 = Math.max(0, y - radius);
    const y2 = Math.min(h - 1, y + radius);
    for (let x = 0; x < w; x++) {
      const x1 = Math.max(0, x - radius);
      const x2 = Math.min(w - 1, x + radius);
      const count = (x2 - x1 + 1) * (y2 - y1 + 1);
      const sum =
        integral[(y2 + 1) * (w + 1) + (x2 + 1)] -
        integral[y1 * (w + 1) + (x2 + 1)] -
        integral[(y2 + 1) * (w + 1) + x1] +
        integral[y1 * (w + 1) + x1];
      const mean = sum / count;
      const idx = y * w + x;
      const v = gray[idx] < mean * (1 - t) ? 0 : 255;
      const p4 = idx * 4;
      d[p4] = d[p4 + 1] = d[p4 + 2] = v;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

// Lightweight Image Forensics: detects digitally flat backgrounds / synthetic sharp overlays / screenshots
function analyzeImageForensics(img) {
  try {
    const c = document.createElement("canvas");
    const w0 = img.naturalWidth || img.width || 320;
    const h0 = img.naturalHeight || img.height || 200;
    const w = 320;
    const h = Math.max(180, Math.round((h0 / Math.max(1, w0)) * 320));
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;

    let flatPairs = 0, totalPairs = 0, highJumpPairs = 0;
    for (let y = 2; y < h - 2; y += 2) {
      for (let x = 2; x < w - 2; x += 2) {
        const i = (y * w + x) * 4;
        const j = (y * w + (x + 1)) * 4;
        const diff = Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]);
        totalPairs++;
        if (diff === 0) flatPairs++;
        if (diff > 240) highJumpPairs++;
      }
    }

    const flatRatio = flatPairs / Math.max(1, totalPairs);
    const sharpRatio = highJumpPairs / Math.max(1, totalPairs);
    const flags = [];
    if (flatRatio > 0.38) flags.push("digitally_flat_background");
    if (sharpRatio > 0.14) flags.push("synthetic_sharp_overlay");

    return {
      suspicious: flags.length > 0,
      flatRatio: Math.round(flatRatio * 100),
      sharpRatio: Math.round(sharpRatio * 100),
      flags
    };
  } catch {
    return { suspicious: false, flatRatio: 0, sharpRatio: 0, flags: [] };
  }
}

// Mode D: Red-Channel Cyan-Guilloche Eraser (erases cyan/blue security waves over Smart NID numbers)
function enhanceCyanGuillocheSafe(canvas, gamma) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const w = canvas.width, h = canvas.height;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  let lo = 255, hi = 0;
  const x0 = Math.floor(w * 0.08), x1 = Math.floor(w * 0.92);
  const y0 = Math.floor(h * 0.08), y1 = Math.floor(h * 0.92);
  for (let y = y0; y < y1; y += 2) {
    let row = y * w * 4;
    for (let x = x0; x < x1; x += 2) {
      const r = d[row + x * 4];
      if (r < lo) lo = r;
      if (r > hi) hi = r;
    }
  }
  const span = Math.max(40, hi - lo);
  const g = gamma || 1.25;

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    let norm = (r - lo) / span;
    if (norm < 0) norm = 0;
    else if (norm > 1) norm = 1;
    norm = Math.pow(norm, g);
    const v = norm > 0.72 ? 255 : Math.max(0, Math.min(255, Math.round(norm * 255)));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

// mode: "gray" | "red" | "adaptive" | "cyan_safe" | null
function renderCanvas(img, targetWidth, deg, cropRect, mode, gamma) {
  const w0 = img.naturalWidth || img.width || 800;
  const h0 = img.naturalHeight || img.height || 500;
  const sx = cropRect ? Math.round(w0 * cropRect.sx) : 0;
  const sy = cropRect ? Math.round(h0 * cropRect.sy) : 0;
  const sw = cropRect ? Math.max(40, Math.round(w0 * cropRect.sw)) : w0;
  const sh = cropRect ? Math.max(40, Math.round(h0 * cropRect.sh)) : h0;

  const width = Math.max(targetWidth, Math.min(sw, 1800));
  const h = Math.round((sh * width) / sw);
  const rad = ((deg || 0) * Math.PI) / 180;
  const sin = Math.abs(Math.sin(rad));
  const cos = Math.abs(Math.cos(rad));

  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(width * cos + h * sin));
  c.height = Math.max(1, Math.round(width * sin + h * cos));
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, c.width, c.height);

  if (deg) {
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate(rad);
    ctx.drawImage(img, sx, sy, sw, sh, -width / 2, -h / 2, width, h);
  } else {
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  }
  if (mode === "gray") enhanceStandardGrayscale(c, gamma || 1.35);
  else if (mode === "red") enhanceRedAndBlackInk(c, gamma || 1.5);
  else if (mode === "adaptive") enhanceAdaptiveLocal(c);
  else if (mode === "cyan_safe") enhanceCyanGuillocheSafe(c, gamma || 1.25);
  return c;
}

const hasNidNum = (texts) => {
  const joined = texts.join("\n");
  return /\d(?:[\s-]?\d){9,}/.test(joined) || /I<BGD\d{9}<\d/i.test(joined);
};

const hasDob = (texts) => {
  const joined = texts.join("\n");
  return /[\dOlI]{1,2}[\s.,/-]*[A-Za-z01458]{3}[A-Za-z]*[\s.,/-]*(?:19|20)\d{2}/.test(joined)
    || /\b\d{6}\d[MF]\d{6,7}BGD/i.test(joined)
    || /(?:BIRTH|DOB)[^0-9]{0,14}\d{1,2}[/-]\d{1,2}[/-](?:19|20)\d{2}/i.test(joined);
};

const hasNidAndDob = (texts) => hasNidNum(texts) && hasDob(texts);

const hasAnyUseful = (texts) => {
  const joined = texts.join("\n");
  return hasNidNum(texts) || hasDob(texts) || /address|blood\s*group|issue\s*date|place\s*of\s*birth/i.test(joined);
};

async function fetchPdfBuffer(url) {
  if (pdfBufCache.has(url)) return pdfBufCache.get(url).slice(0);
  let buf = null;
  try {
    const r = await fetch(url, { credentials: "include" });
    if (r.ok) buf = await r.arrayBuffer();
  } catch { /* retry without credentials for signed OSS/S3 URLs */ }
  if (!buf) {
    try {
      const r2 = await fetch(url, { credentials: "omit" });
      if (r2.ok) buf = await r2.arrayBuffer();
    } catch { /* fallback to background service worker fetch (bypasses CORS) */ }
  }
  if (!buf) {
    buf = await new Promise((resolve, reject) => {
      try {
        chrome.runtime.sendMessage({ type: "fetchDataUrl", url, timeout: 15000 }, (r) => {
          if (chrome.runtime.lastError || !r || !r.ok || !r.dataUrl) {
            return reject(new Error((r && r.error) || "PDF ডাউনলোড হয়নি"));
          }
          const idx = r.dataUrl.indexOf(",");
          const b64 = idx >= 0 ? r.dataUrl.slice(idx + 1) : "";
          const bin = atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          resolve(bytes.buffer);
        });
      } catch (e) {
        reject(e);
      }
    });
  }
  if (pdfBufCache.size > 15) pdfBufCache.clear();
  pdfBufCache.set(url, buf.slice(0));
  return buf;
}

function isPdfMagic(buf) {
  if (!buf || buf.byteLength < 5) return false;
  const b = new Uint8Array(buf, 0, 5);
  return b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d;
}

function detectImageMime(buf) {
  if (!buf || buf.byteLength < 12) return "";
  const b = new Uint8Array(buf, 0, 12);
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return "image/gif";
  if (b[0] === 0x42 && b[1] === 0x4d) return "image/bmp";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return "";
}

// Chrome on Windows/Linux has NO native BarcodeDetector, so we ship a local ZXing (wasm) ponyfill in lib/.
let zxingReady = null;
async function getBarcodeDetectorClass() {
  const wanted = ["qr_code", "pdf417", "aztec", "data_matrix", "code_128"];
  try {
    if (typeof BarcodeDetector !== "undefined" && typeof BarcodeDetector.getSupportedFormats === "function") {
      const sup = await BarcodeDetector.getSupportedFormats();
      if (sup.includes("qr_code") && sup.includes("pdf417")) return { Cls: BarcodeDetector, formats: wanted.filter((f) => sup.includes(f)) };
    }
  } catch { /* fall through to ZXing */ }
  const api = self.BarcodeDetectionAPI;
  if (!api || !api.BarcodeDetector) return null;
  if (!zxingReady) {
    zxingReady = Promise.resolve(api.prepareZXingModule({
      overrides: { locateFile: (path, prefix) => (/\.wasm$/.test(path) ? chrome.runtime.getURL("lib/" + path) : prefix + path) },
      fireImmediately: true
    })).catch((e) => { zxingReady = null; throw e; });
  }
  try { await zxingReady; } catch { return null; }
  return { Cls: api.BarcodeDetector, formats: wanted };
}

async function scanQrAndBarcodes(img) {
  const found = [];
  const seen = new Set();
  const pick = await getBarcodeDetectorClass();
  if (!pick) return found;
  let detector = null;
  try { detector = new pick.Cls({ formats: pick.formats }); }
  catch { try { detector = new pick.Cls(); } catch { return found; } }

  const pushHits = (codes) => {
    for (const c of codes || []) {
      const raw = String(c && c.rawValue ? c.rawValue : "").trim();
      if (!raw || seen.has(raw)) continue;
      seen.add(raw);
      found.push({ format: c.format || "qr_code", rawValue: raw });
    }
  };

  const tryDetect = async (source) => {
    try {
      const codes = await detector.detect(source);
      pushHits(codes);
    } catch { /* ignore single-pass detect error */ }
  };

  await tryDetect(img);
  if (found.length) return found;

  const passes = [
    [1900, 0, { sx: 0.0, sy: 0.0, sw: 1.0, sh: 0.48 }, null, 1.0],
    [1900, 0, { sx: 0.0, sy: 0.0, sw: 1.0, sh: 0.48 }, "gray", 1.15],
    [2000, 0, { sx: 0.05, sy: 0.46, sw: 0.90, sh: 0.46 }, null, 1.0],
    [2000, 0, { sx: 0.05, sy: 0.46, sw: 0.90, sh: 0.46 }, "gray", 1.15],
    [1650, 0, null, "gray", 1.15],
    [1650, 90, null, null, 1.0],
    [1650, 270, null, null, 1.0],
    [1650, 180, null, null, 1.0],
    [1650, 90, null, "gray", 1.15],
    [1650, 270, null, "gray", 1.15],
    [1650, 180, null, "gray", 1.15],
    [1650, -12, null, "gray", 1.15],
    [1650, 12, null, "gray", 1.15],
    [1650, -25, null, "gray", 1.15],
    [1650, 25, null, "gray", 1.15],
    [1650, 78, null, "gray", 1.15],
    [1650, 102, null, "gray", 1.15],
    [1650, 258, null, "gray", 1.15],
    [1650, 282, null, "gray", 1.15],
  ];

  for (const [w, deg, crop, mode, gamma] of passes) {
    const c = renderCanvas(img, w, deg, crop, mode, gamma);
    await tryDetect(c);
    if (found.length) return found;
  }

  return found;
}

window.addEventListener("message", async (e) => {
  const m = e.data;
  if (!m) return;
  if (m.type === "warmup") {
    getWorkerSlot(0).catch(() => {});
    getWorkerSlot(1).catch(() => {});
    getBarcodeDetectorClass().catch(() => {});
    return;
  }

  /* ------------------------------------------------------------ PDF Statement Analysis */
  if (m.type === "pdf-request") {
    try {
      let buf = (m.buffer && m.buffer.byteLength > 0) ? m.buffer : null;
      if (!buf && m.url) {
        buf = await fetchPdfBuffer(m.url);
      }
      if (!buf || !buf.byteLength) throw new Error("PDF ডাটা পাওয়া যায়নি");

      if (!isPdfMagic(buf)) {
        const mime = detectImageMime(buf);
        if (mime) {
          const blob = new Blob([buf], { type: mime });
          const blobUrl = URL.createObjectURL(blob);
          let img;
          try { img = await loadRawImage(blobUrl); } finally { URL.revokeObjectURL(blobUrl); }
          const slot = await acquireWorker();
          let imgText = "";
          try {
            const r1 = await slot.worker.recognize(renderCanvas(img, 1800, 0, null, "gray", 1.25));
            imgText = (r1 && r1.data && r1.data.text) || "";
          } finally {
            slot.release();
          }
          const lines = imgText.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
          const meta = { isImageAttachment: true, textChars: imgText.length };
          const analysis = window.TPStmt.analyze({
            lines,
            structuredRows: [],
            meta,
            customerName: m.customerName || "",
            guarantorName: m.guarantorName || "",
            guarantorRelation: m.guarantorRelation || "",
            customerFather: m.customerFather || "",
            customerMother: m.customerMother || "",
            customerHusband: m.customerHusband || "",
            guarantorFather: m.guarantorFather || "",
            guarantorMother: m.guarantorMother || "",
            guarantorHusband: m.guarantorHusband || "",
            spouseProof: m.spouseProof || "",
            appDate: m.appDate || "",
            cfg: m.cfg || {},
            lang: m.lang || "bn",
          });
          window.parent.postMessage({
            type: "pdf-result",
            id: m.id,
            analysis,
            unlockedWith: "",
            isImageAttachment: true,
          }, "*");
          return;
        }
        throw new Error("ফাইলটি বৈধ PDF বা ছবি নয় (সম্ভবত পেজ/HTML এসেছে)");
      }

      const extracted = await window.TPStmtPdf.extractPdfWithPasswords(buf, m.passwords || []);
      let lines = extracted.lines || [];
      let structuredRows = extracted.structuredRows || [];
      let meta = extracted.meta || {};

      if ((meta.textChars || 0) < 40 && window.pdfjsLib) {
        const task = window.pdfjsLib.getDocument({ data: new Uint8Array(buf.slice(0)), password: extracted.unlockedWith || undefined });
        const doc = await task.promise;
        const maxPages = Math.min(doc.numPages, 8);
        const ocrTexts = [];
        const slot = await acquireWorker();
        try {
          for (let p = 1; p <= maxPages; p++) {
            const page = await doc.getPage(p);
            const vp = page.getViewport({ scale: 2.0 });
            const canvas = document.createElement("canvas");
            canvas.width = Math.round(vp.width);
            canvas.height = Math.round(vp.height);
            await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
            enhanceStandardGrayscale(canvas, 1.3);
            const r = await slot.worker.recognize(canvas);
            if (r && r.data && r.data.text) ocrTexts.push(r.data.text);
          }
        } finally {
          slot.release();
        }
        const joinedOcr = ocrTexts.join("\n");
        if (joinedOcr.trim().length > (meta.textChars || 0)) {
          lines = joinedOcr.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
          structuredRows = [];
          meta = Object.assign({}, meta, { textChars: joinedOcr.length, ocrFallback: true });
        }
      }

      const analysis = window.TPStmt.analyze({
        lines,
        structuredRows,
        meta,
        customerName: m.customerName || "",
        guarantorName: m.guarantorName || "",
        guarantorRelation: m.guarantorRelation || "",
        customerFather: m.customerFather || "",
        customerMother: m.customerMother || "",
        customerHusband: m.customerHusband || "",
        guarantorFather: m.guarantorFather || "",
        guarantorMother: m.guarantorMother || "",
        guarantorHusband: m.guarantorHusband || "",
        spouseProof: m.spouseProof || "",
        appDate: m.appDate || "",
        cfg: m.cfg || {},
        lang: m.lang || "bn",
      });

      window.parent.postMessage({
        type: "pdf-result",
        id: m.id,
        analysis,
        unlockedWith: extracted.unlockedWith || "",
      }, "*");
    } catch (err) {
      const msg = String((err && err.message) || err || "PDF পড়া যায়নি");
      const isPw = /password/i.test(msg);
      window.parent.postMessage({
        type: "pdf-result",
        id: m.id,
        passwordFailed: isPw,
        error: isPw
          ? "PDF Password-protected (Customer বা Guarantor কারো ফোন নম্বর দিয়ে খোলেনি)"
          : msg,
      }, "*");
    }
    return;
  }

  /* ------------------------------------------------------------ Image OCR (NID & IMEI) */
  if (m.type !== "ocr-request") return;

  try {
    const img = await loadImageElement(m.url);
    const forensics = analyzeImageForensics(img);
    const w0 = img.naturalWidth || img.width || 800;
    const h0 = img.naturalHeight || img.height || 500;
    const isPortrait = h0 > w0 * 1.15;

    let qrCodes = [];
    if (m.mode !== "viewer") {
      try { qrCodes = await scanQrAndBarcodes(img); } catch { qrCodes = []; }
    }

    const slot = await acquireWorker();
    const w = slot.worker;
    const texts = [];

    try {
      if (m.mode === "viewer") {
        const r1 = await w.recognize(renderCanvas(img, 1800, 0, null, "gray", 1.25));
        texts.push(r1.data.text);
        if (!/\d(?:[\s-]?\d){13,}/.test(r1.data.text)) {
          const r2 = await w.recognize(renderCanvas(img, 1800, 0, null, "red", 1.4));
          texts.push(r2.data.text);
        }
        if (!/\d(?:[\s-]?\d){13,}/.test(texts.join("\n"))) {
          const r3 = await w.recognize(renderCanvas(img, 1800, 0, null, "adaptive"));
          texts.push(r3.data.text);
        }
      } else if (!isPortrait) {
        if (m.side === "back") {
          const rBack1 = await w.recognize(renderCanvas(img, 1650, 0, null, "gray", 1.3));
          texts.push(rBack1.data.text);
          if (!hasAnyUseful(texts)) {
            const rBack2 = await w.recognize(renderCanvas(img, 1750, 0, { sx: 0.0, sy: 0.45, sw: 1.0, sh: 0.55 }, "adaptive"));
            texts.push(rBack2.data.text);
          }
          if (!hasAnyUseful(texts)) {
            const rBack3 = await w.recognize(renderCanvas(img, 1650, 180, null, "gray", 1.3));
            texts.push(rBack3.data.text);
          }
        } else {
          // Pass 1: Hologram-safe Standard Grayscale (fast & accurate for Smart NIDs)
          const rGray = await w.recognize(renderCanvas(img, 1450, 0, null, "gray", 1.3));
          texts.push(rGray.data.text);

          // Pass 2: Cyan-Guilloche Safe (erases blue/cyan waves) if NID or DOB is missing
          if (!hasNidAndDob(texts)) {
            const rCyan = await w.recognize(renderCanvas(img, 1650, 0, { sx: 0.22, sy: 0.32, sw: 0.78, sh: 0.68 }, "cyan_safe", 1.25));
            texts.push(rCyan.data.text);
          }

          // Pass 3: Red-ink enhancer (only if NID or DOB still missing — crucial for laminated red-text NIDs)
          if (!hasNidAndDob(texts)) {
            const rRed = await w.recognize(renderCanvas(img, 1650, 0, { sx: 0.25, sy: 0.35, sw: 0.75, sh: 0.65 }, "red", 1.55));
            texts.push(rRed.data.text);
          }

          // Pass 4: Adaptive Local Thresholding + high-res bottom strip (handles glare, shadows, or small NID font)
          if (!hasNidAndDob(texts)) {
            const rAdapt = await w.recognize(renderCanvas(img, 1700, 0, { sx: 0.20, sy: 0.35, sw: 0.80, sh: 0.65 }, "adaptive"));
            texts.push(rAdapt.data.text);
          }

          // Pass 5: Upside-down 180 deg fallback
          if (!hasAnyUseful(texts)) {
            const r180 = await w.recognize(renderCanvas(img, 1450, 180, null, "gray", 1.35));
            texts.push(r180.data.text);
            if (!hasNidAndDob(texts)) {
              const r180Red = await w.recognize(renderCanvas(img, 1500, 180, null, "red", 1.55));
              texts.push(r180Red.data.text);
            }
          }
        }
      } else {
        // Portrait image (rotated 90/270 deg)
        const rRot1 = await w.recognize(renderCanvas(img, 1450, 90, null, "gray", 1.3));
        texts.push(rRot1.data.text);
        if (!hasNidAndDob(texts)) {
          const rRot1Cyan = await w.recognize(renderCanvas(img, 1550, 90, null, "cyan_safe", 1.25));
          texts.push(rRot1Cyan.data.text);
        }
        if (!hasNidAndDob(texts)) {
          const rRot1Red = await w.recognize(renderCanvas(img, 1550, 90, null, "red", 1.55));
          texts.push(rRot1Red.data.text);
        }
        if (!hasAnyUseful(texts)) {
          const rRot2 = await w.recognize(renderCanvas(img, 1450, 270, null, "gray", 1.3));
          texts.push(rRot2.data.text);
          if (!hasNidAndDob(texts)) {
            const rRot2Red = await w.recognize(renderCanvas(img, 1550, 270, null, "red", 1.55));
            texts.push(rRot2Red.data.text);
          }
        }
      }
    } finally {
      slot.release();
    }

    window.parent.postMessage({ type: "ocr-result", id: m.id, texts, qrCodes, forensics }, "*");
  } catch (err) {
    window.parent.postMessage({ type: "ocr-result", id: m.id, error: String((err && err.message) || err) }, "*");
  }
});

window.parent.postMessage({ type: "ocr-ready" }, "*");
