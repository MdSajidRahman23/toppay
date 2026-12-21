/* statement-core.js - PURE logic for the Statement Checker. No DOM, no network, no storage. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TPStmt = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const CONFIG = {
    minMonth: 2000,
    highMrp: 50000,
    highMrpTx3: 15000,
    tx3Exempt: 30000,
    tolerance: 60,
    months: 3,
    excludeLastDays: 0,   // owner (13 Dec): the days right before the application ARE counted
  };

  const FIRST_BLOOD = new Set(["father", "mother", "son", "daughter", "brother", "sister"]);
  const ALLOWED_GUARANTOR_RELATIONS = new Set(["father", "mother", "son", "daughter", "brother", "sister", "spouse"]);

  /* ------------------------------------------------------------ names */
  const BN = {
    "অ":"o","আ":"a","ই":"i","ঈ":"i","উ":"u","ঊ":"u","ঋ":"ri","এ":"e","ঐ":"oi","ও":"o","ঔ":"ou",
    "া":"a","ি":"i","ী":"i","ু":"u","ূ":"u","ৃ":"ri","ে":"e","ৈ":"oi","ো":"o","ৌ":"ou",
    "ক":"k","খ":"kh","গ":"g","ঘ":"gh","ঙ":"ng","চ":"ch","ছ":"ch","জ":"j","ঝ":"jh","ঞ":"n","ট":"t","ঠ":"th","ড":"d","ঢ":"dh","ণ":"n",
    "ত":"t","থ":"th","দ":"d","ধ":"dh","ন":"n","প":"p","ফ":"f","ব":"b","ভ":"v","ম":"m","য":"j","র":"r","ল":"l","শ":"sh","ষ":"sh","স":"s","হ":"h",
    "ড়":"r","ঢ়":"r","য়":"y","ৎ":"t","ং":"ng","ঃ":"","ঁ":"","্":""
  };
  const TITLES_STRICT = new Set(["md", "mo", "mohd", "mst", "mrs", "mr", "ms", "miss", "late", "alhaj", "haji"]);

  function translit(s) {
    let out = "";
    for (const ch of String(s || "").normalize("NFD")) out += (ch in BN ? BN[ch] : ch);
    return out;
  }
  function nameTokens(s) {
    const cleaned = String(s || "")
      .replace(/মোঃ|মোসাঃ|মোসা\.|মো\.|মিসেস|মিস্টার|মিঃ|মৃত/g, " ");
    const t = translit(cleaned).toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);
    return t.filter((w) => !TITLES_STRICT.has(w));
  }
  const vowelless = (w) => w.replace(/[aeiouy]/g, "").replace(/(.)\1+/g, "$1");
  function lev(a, b) {
    const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) dp[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return dp[a.length][b.length];
  }

  function strictNameMatch(nidName, stmtName) {
    const A = nameTokens(nidName);
    const B = nameTokens(stmtName);
    if (!A.length || !B.length) {
      return { ok: false, score: 0, level: "mismatch", diff: 99, problem: "নাম পাওয়া যায়নি।" };
    }

    const pairs = [];
    const usedA = new Set();
    const usedB = new Set();
    const allEdges = [];
    for (let i = 0; i < A.length; i++) {
      for (let j = 0; j < B.length; j++) {
        allEdges.push({ i, j, d: lev(A[i], B[j]) });
      }
    }
    allEdges.sort((x, y) => x.d - y.d || x.i - y.i || x.j - y.j);
    for (const e of allEdges) {
      if (usedA.has(e.i) || usedB.has(e.j)) continue;
      usedA.add(e.i);
      usedB.add(e.j);
      pairs.push({ nidWord: A[e.i], stmtWord: B[e.j], d: e.d });
    }

    const missingInStmt = A.filter((_, i) => !usedA.has(i));
    const extraInStmt = B.filter((_, j) => !usedB.has(j));

    let totalAlphabetDiff = pairs.reduce((s, p) => s + p.d, 0);
    for (const w of missingInStmt) totalAlphabetDiff += w.length;
    for (const w of extraInStmt) totalAlphabetDiff += w.length;

    if (totalAlphabetDiff <= 1) {
      const note = totalAlphabetDiff === 1
        ? (() => {
            const p = pairs.find((x) => x.d === 1);
            return p ? `১টি অক্ষর অমিল ("${p.stmtWord}" ↔ "${p.nidWord}") — অনুমোদিত` : "১টি অক্ষর অমিল — অনুমোদিত";
          })()
        : null;
      return {
        ok: true,
        score: totalAlphabetDiff === 0 ? 1 : 0.95,
        level: "match",
        diff: totalAlphabetDiff,
        note,
        problem: null,
      };
    }

    const problems = [];
    for (const p of pairs) {
      if (p.d > 0) {
        problems.push(`"${p.stmtWord}" বনাম NID-তে "${p.nidWord}" (${p.d}টি অক্ষর ভিন্ন)`);
      }
    }
    if (missingInStmt.length) {
      problems.push(`NID-র "${missingInStmt.join(" ")}" অংশটি Statement-এ নেই`);
    }
    if (extraInStmt.length) {
      problems.push(`Statement-এ অতিরিক্ত অংশ আছে: "${extraInStmt.join(" ")}"`);
    }

    const problemStr = `মোট ${totalAlphabetDiff}টি অক্ষর অমিল (সর্বোচ্চ ১টি অনুমোদিত): ${problems.join("; ")}`;
    return {
      ok: false,
      score: Math.max(0, Math.round((1 - totalAlphabetDiff / Math.max(A.join("").length, B.join("").length, 1)) * 100) / 100),
      level: "mismatch",
      diff: totalAlphabetDiff,
      problem: problemStr,
    };
  }

  function relationWordMatch(a, b) {
    if (a === b) return 1;
    if (a.length === 1 || b.length === 1) return a[0] === b[0] ? 0.75 : 0;
    if (vowelless(a) === vowelless(b) && vowelless(a).length >= 2) return 0.95;
    const d = lev(a, b);
    const maxL = Math.max(a.length, b.length);
    if (d <= 1) return 0.9;
    if (d <= 2 && maxL >= 5) return 0.85;
    if (d / maxL <= 0.34) return 0.8;
    return 0;
  }

  function relationNameMatch(a, b) {
    const A = nameTokens(a), B = nameTokens(b);
    if (!A.length || !B.length) return { ok: false, score: 0, level: "mismatch" };
    const [short, long] = A.length <= B.length ? [A, B] : [B, A];
    const used = new Set();
    let sum = 0;
    for (const w of short) {
      let best = 0, bi = -1;
      long.forEach((x, i) => {
        if (used.has(i)) return;
        const s = relationWordMatch(w, x);
        if (s > best) { best = s; bi = i; }
      });
      if (bi >= 0) used.add(bi);
      sum += best;
    }
    const score = Math.round((sum / short.length) * 100) / 100;
    const ok = score >= 0.8;
    return { ok, score, level: ok ? "match" : "mismatch" };
  }

  function nameMatch(a, b) {
    return strictNameMatch(a, b);
  }

  function verifyGuarantorRelation(opts) {
    const o = opts || {};
    const rel = String(o.relation || "").toLowerCase().trim();
    const stmtMismatch = Boolean(o.statementNameMismatch);
    const custName = String(o.customerName || "").trim();
    const custFather = String(o.customerFather || "").trim();
    const custMother = String(o.customerMother || "").trim();
    const guarName = String(o.guarantorName || "").trim();
    const guarFather = String(o.guarantorFather || "").trim();
    const guarMother = String(o.guarantorMother || "").trim();
    const guarHusband = String(o.guarantorHusband || "").trim();
    const spouseProof = String(o.spouseProof || "").trim();

    if (!rel) {
      return { status: "missing", ok: null, returnTid: null, text: "Guarantor-এর সম্পর্ক নির্বাচন করুন।" };
    }

    if (!ALLOWED_GUARANTOR_RELATIONS.has(rel)) {
      if (stmtMismatch) {
        return {
          status: "not_allowed",
          ok: false,
          returnTid: "stm.28",
          text: "❌ গ্রহণযোগ্য নয় (RETURN): Statement-এ Name Mismatch থাকলে রক্তের সম্পর্ক (Father, Mother, Son, Daughter, Brother, Sister) অথবা প্রমাণসহ Wife ছাড়া অন্য কারো Statement চলবে না।",
        };
      }
      const relLabels = { other_relative: "অন্য আত্মীয় / Cousin", friend: "বন্ধু (Friend)", colleague: "সহকর্মী (Colleague)" };
      return {
        status: "ok_guarantor_only",
        ok: true,
        returnTid: null,
        text: `✅ Guarantor হিসেবে "${relLabels[rel] || rel}" গ্রহণযোগ্য। (শুধুমাত্র Statement অন্য কারো নামে হলে First Blood / প্রমাণসহ Wife লাগবে; Customer-এর নিজের Statement হলে কোনো সমস্যা নেই।)`,
      };
    }

    if (rel === "father" || rel === "mother") {
      const label = rel === "father" ? "Father" : "Mother";
      const targetParent = rel === "father" ? custFather : custMother;
      if (!targetParent || !guarName) {
        return {
          status: "need_check",
          ok: null,
          returnTid: null,
          text: `ℹ️ ${label} যাচাই: Customer-এর NID-র ${label} নামের সাথে Guarantor-এর NID নাম মিলিয়ে দেখুন (বানান ভুল বা Mrs/Md থাকলে সমস্যা নেই)।`,
        };
      }
      const m = relationNameMatch(targetParent, guarName);
      if (m.ok) {
        return {
          status: "match",
          ok: true,
          returnTid: null,
          text: `✅ ${label} সম্পর্ক মিলেছে: Guarantor-এর নাম ("${guarName}") Customer-এর NID-র ${label} নামের ("${targetParent}") সাথে মিলেছে।`,
        };
      }
      return {
        status: "mismatch",
        ok: false,
        returnTid: "stm.28",
        text: `❌ ${label} নাম অমিল: Guarantor-এর NID নাম ("${guarName}") Customer-এর NID-র ${label} নামের ("${targetParent}") সাথে মেলেনি।`,
      };
    }

    if (rel === "son" || rel === "daughter") {
      const label = rel === "son" ? "Son" : "Daughter";
      if (!custName || (!guarFather && !guarMother)) {
        return {
          status: "need_check",
          ok: null,
          returnTid: null,
          text: `ℹ️ ${label} যাচাই: Customer-এর নাম Guarantor-এর NID-র Father অথবা Mother-এর জায়গায় আছে কিনা দেখুন (বানান ভুল বা Mrs/Md থাকলে সমস্যা নেই)।`,
        };
      }
      const mf = guarFather ? relationNameMatch(custName, guarFather) : { ok: false };
      const mm = guarMother ? relationNameMatch(custName, guarMother) : { ok: false };
      if (mf.ok || mm.ok) {
        const matchedSide = mf.ok ? `Father ("${guarFather}")` : `Mother ("${guarMother}")`;
        return {
          status: "match",
          ok: true,
          returnTid: null,
          text: `✅ ${label} সম্পর্ক মিলেছে: Customer-এর নাম ("${custName}") Guarantor-এর NID-র ${matchedSide}-এর সাথে মিলেছে।`,
        };
      }
      return {
        status: "mismatch",
        ok: false,
        returnTid: "stm.28",
        text: `❌ ${label} নাম অমিল: Customer-এর নাম ("${custName}") Guarantor-এর NID-র Father ("${guarFather || "—"}") বা Mother ("${guarMother || "—"}") কারো সাথে মেলেনি।`,
      };
    }

    if (rel === "spouse") {
      const custHusband = String(o.customerHusband || "").trim();
      if (custHusband && guarName) {
        const mch = relationNameMatch(custHusband, guarName);
        if (mch.ok) {
          return {
            status: "match",
            ok: true,
            returnTid: null,
            text: `✅ Spouse সম্পর্ক মিলেছে: Customer-এর NID-তে স্বামীর নাম ("${custHusband}") Guarantor-এর নামের ("${guarName}") সাথে মিলেছে।`,
          };
        }
      }
      if (guarHusband) {
        if (!custName) {
          return {
            status: "need_check",
            ok: null,
            returnTid: null,
            text: `ℹ️ Wife যাচাই: Wife-এর NID-তে স্বামীর নাম ("${guarHusband}") আছে — Customer-এর NID নামের সাথে মিলিয়ে দেখুন।`,
          };
        }
        const mh = relationNameMatch(custName, guarHusband);
        if (mh.ok) {
          return {
            status: "match",
            ok: true,
            returnTid: null,
            text: `✅ Wife সম্পর্ক মিলেছে: Wife-এর NID-তে স্বামীর নাম ("${guarHusband}") Customer-এর নামের ("${custName}") সাথে মিলেছে।`,
          };
        }
        return {
          status: "mismatch",
          ok: false,
          returnTid: "stm.16",
          text: `❌ Wife-এর NID-তে স্বামীর নাম অমিল: Wife-এর NID-তে স্বামীর নাম "${guarHusband}", কিন্তু Customer-এর নাম "${custName}"।`,
        };
      }
      if (spouseProof && spouseProof !== "none") {
        const proofLabel = {
          marriage_certificate: "Marriage Certificate",
          child_nid: "সন্তানের NID",
          qr_birth_certificate: "সন্তানের Birth Certificate",
        }[spouseProof] || spouseProof;
        return {
          status: "match_proof",
          ok: true,
          returnTid: null,
          text: `✅ Wife প্রমাণ সংযুক্ত (${proofLabel}): ডকুমেন্টে স্বামী-স্ত্রী উভয়ের নাম আছে কিনা নিশ্চিত হয়ে পাস দিন।`,
        };
      }
      return {
        status: "need_spouse_proof",
        ok: false,
        returnTid: "stm.16",
        text: "⚠️ Wife-এর NID-তে স্বামীর নাম নেই: Marriage Certificate অথবা তাদের সন্তানের NID / Birth Certificate চাইতে হবে (সেখানে স্বামী-স্ত্রী উভয়ের নাম আছে কিনা দেখতে হবে)।",
      };
    }

    if (rel === "brother" || rel === "sister") {
      const label = rel === "brother" ? "Brother" : "Sister";
      if ((!custFather && !custMother) || (!guarFather && !guarMother)) {
        return {
          status: "need_check",
          ok: null,
          returnTid: null,
          text: `ℹ️ ${label} যাচাই: Customer ও Guarantor দুজনের NID-তে বাবা ও মায়ের নাম একই আছে কিনা দেখুন (Mrs/Md বা বানান ভুল থাকলে সমস্যা নেই)।`,
        };
      }
      const fOk = custFather && guarFather ? relationNameMatch(custFather, guarFather).ok : null;
      const mOk = custMother && guarMother ? relationNameMatch(custMother, guarMother).ok : null;
      if (fOk === false || mOk === false) {
        const parts = [];
        if (fOk === false) parts.push(`পিতার নাম অমিল ("${custFather}" ≠ "${guarFather}")`);
        if (mOk === false) parts.push(`মাতার নাম অমিল ("${custMother}" ≠ "${guarMother}")`);
        return {
          status: "mismatch",
          ok: false,
          returnTid: "stm.28",
          text: `❌ ${label} সম্পর্ক অমিল: দুজনের বাবা-মায়ের নাম এক হতে হবে — ${parts.join(", ")}।`,
        };
      }
      if (fOk === true && mOk === true) {
        return {
          status: "match",
          ok: true,
          returnTid: null,
          text: `✅ ${label} সম্পর্ক মিলেছে: দুজনের বাবা ("${custFather}") ও মায়ের ("${custMother}") নাম একই আছে।`,
        };
      }
      return {
        status: "need_check",
        ok: null,
        returnTid: null,
        text: `ℹ️ ${label} যাচাই: একজনের নাম মিলেছে, বাবা ও মা উভয়ের নাম দুই NID-তেই মিলিয়ে নিন।`,
      };
    }

    return { status: "unknown", ok: null, returnTid: null, text: "" };
  }

  /* ------------------------------------------------------------ amounts & dates */
  function toAscii(s) { return String(s == null ? "" : s).replace(/[০-৯]/g, (d) => "০১২৩৪৫৬৭৮৯".indexOf(d)); }
  function parseAmount(s) {
    const t = toAscii(s).replace(/[,\s৳]|tk|bdt/gi, "");
    if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return null;
    return Number(t);
  }
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const iso = (y, m, d) => {
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
      ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` : null;
  };
  const DATE_RES = [
    [/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/, (m) => iso(+m[1], +m[2], +m[3])],
    [/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/, (m) => iso(+m[3], +m[2], +m[1])],
    [/\b(\d{1,2})[\s-]([A-Za-z]{3})[a-z]*[\s,-]+(\d{4})\b/, (m) => (MON[m[2].toLowerCase()] ? iso(+m[3], MON[m[2].toLowerCase()], +m[1]) : null)],
    [/\b(\d{1,2})[\s-]([A-Za-z]{3})[\s-](\d{2})\b/, (m) => (MON[m[2].toLowerCase()] ? iso(2000 + (+m[3]), MON[m[2].toLowerCase()], +m[1]) : null)],
  ];

  function parseTimestamp(isoDate, rawText) {
    if (!isoDate || !rawText) return null;
    const m = /\b(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AP]M)?\b/i.exec(toAscii(rawText));
    if (!m) return null;
    let hh = +m[1];
    const mm = +m[2];
    const ss = +(m[3] || 0);
    const ap = (m[4] || "").toUpperCase();
    if (mm > 59 || ss > 59) return null;
    if (ap === "PM" && hh < 12) hh += 12;
    else if (ap === "AM" && hh === 12) hh = 0;
    if (hh > 23) return null;
    const ms = Date.parse(`${isoDate}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}Z`);
    return Number.isNaN(ms) ? null : ms;
  }

  function extractTrxId(rawText, isBkash) {
    const s = toAscii(rawText);
    if (isBkash) {
      const explicit = /TRX\s*ID\s*[:\-]?\s*([A-Z0-9]{8,12})\b/i.exec(s);
      if (explicit && /\d/.test(explicit[1])) return explicit[1].toUpperCase();
      const tok = /\b(?=[A-Z0-9]{10}\b)(?=.*[A-Z])(?=.*\d)[A-Z0-9]{10}\b/.exec(s);
      return tok ? tok[0] : null;
    }
    const explicit = /TRX\s*ID\s*[:\-]?\s*([A-Za-z0-9]+)/i.exec(s);
    if (explicit) return explicit[1];
    const tok = /\b(?=[A-Za-z0-9]{8,14}\b)(?=.*[A-Za-z])(?=.*\d)[A-Za-z0-9]+\b/.exec(s);
    return tok ? tok[0] : null;
  }

  function findDate(line) {
    const s = toAscii(line);
    for (const [re, fn] of DATE_RES) {
      const m = re.exec(s);
      if (m) {
        const d = fn(m);
        if (d) {
          const ts = parseTimestamp(d, s);
          return {
            date: d,
            ts,
            rest: (s.slice(0, m.index) + " " + s.slice(m.index + m[0].length)).replace(/\b\d{1,2}:\d{2}(:\d{2})?\s*([AP]M)?/gi, " "),
          };
        }
      }
    }
    return null;
  }

  /* ------------------------------------------------------------ provider & bKash/Nagad specifics */
  const PROVIDERS = [
    { id: "bkash", re: /bkash/i, verified: true, fullCheck: true },
    { id: "nagad", re: /nagad/i, verified: true, fullCheck: true },
    { id: "rocket", re: /rocket|dutch[\s-]*bangla/i, verified: false, fullCheck: false },
    { id: "bank", re: /\bbank\b|islami|brac|city\s*bank|eastern|prime|mutual\s*trust|sonali|janata|agrani|rupali|pubali|uttara|ific|ncc|one\s*bank|standard\s*chartered|hsbc|ab\s*bank|southeast|mercantile|jamuna|shahjalal|exim|social\s*islami|al[\s-]*arafah|first\s*security|premier\s*bank|dhaka\s*bank|midland|modhumoti|nrb|sbac|padma|shimanto|citizens|bengal\s*commercial|community\s*bank|global\s*islami|union\s*bank|meghna/i, verified: false, fullCheck: false },
  ];
  const BANK_HEADER_RE = /(?:islami\s*bank|bank\s*bangladesh|bank\s*plc|bank\s*ltd|bank\s*limited|agent\s*banking|account\s*statement|statement\s*of\s*account|brac\s*bank|city\s*bank|dutch[\s-]*bangla\s*bank|eastern\s*bank|prime\s*bank|mutual\s*trust|sonali\s*bank|janata\s*bank|agrani\s*bank|rupali\s*bank|pubali\s*bank|uttara\s*bank|ific\s*bank|ncc\s*bank|one\s*bank|standard\s*chartered|hsbc|ab\s*bank|southeast\s*bank|mercantile\s*bank|jamuna\s*bank|shahjalal|exim\s*bank|social\s*islami|al[\s-]*arafah|first\s*security|premier\s*bank|dhaka\s*bank|midland\s*bank|modhumoti\s*bank|nrb\s*bank|sbac\s*bank|padma\s*bank|shimanto\s*bank|citizens\s*bank|bengal\s*commercial|community\s*bank|global\s*islami|union\s*bank|meghna\s*bank)/i;

  function detectProvider(lines, meta) {
    const mt = meta || {};
    const maker = [mt.author, mt.creator, mt.title, mt.producer].join(" ");
    // The HEADER = everything before the transaction table. Transaction rows must NOT decide the provider: a bKash
    // row like "MFS Transfer (NPSB) ... / TRX ID: ... / Nagad" mentions Nagad, a Nagad row can mention bKash.
    const tblAt = lines.findIndex((l, i) => i > 2 && /(?:Date\s*&?\s*Time|Txn\s*Date\s*Time|Transaction\s*Type|\bSl\.\s)/i.test(l) && /Balance/i.test(l));
    const topHead = lines.slice(0, tblAt > 0 ? Math.min(tblAt, 24) : 16).join(" ");
    const head = lines.slice(0, 40).join(" ");
    const tail = lines.slice(-20).join(" ");
    const bkashStrong = /bKash\s*Statement|bKash\s*Account\s*Number|www\.bkash\.com|\b16247\b/i.test(topHead) || /bkash/i.test(maker);
    const nagadStrong = (/Statement Generation Date/i.test(topHead) && /Last KYC Status/i.test(topHead))
      || /ডাক বিভাগের ডিজিটাল লেনদেন|nagad\.com\.bd/i.test(topHead + " " + tail) || /nagad/i.test(maker);
    if (bkashStrong && !nagadStrong) return PROVIDERS.find((p) => p.id === "bkash");
    if (nagadStrong && !bkashStrong) return PROVIDERS.find((p) => p.id === "nagad");
    if (bkashStrong && nagadStrong) return PROVIDERS.find((p) => p.id === (/bKash\s*Statement/i.test(topHead) ? "bkash" : "nagad"));
    if (/\bnagad\b|নগদ/i.test(topHead) && !/transfer\s*to|send\s*money\s*to|wallet/i.test(topHead)) return PROVIDERS.find((p) => p.id === "nagad");
    if (/Customer\s*Wallet|bkash/i.test(topHead)) return PROVIDERS.find((p) => p.id === "bkash");

    const hasBankTableCols = (/\bWithdraw\b/i.test(head) && /\bDeposit\b/i.test(head))
      || (/\bDebit\b/i.test(head) && /\bCredit\b/i.test(head) && /\bBalance\b/i.test(head) && !/bkash|nagad/i.test(topHead));
    if (BANK_HEADER_RE.test(topHead) || hasBankTableCols) {
      return PROVIDERS.find((p) => p.id === "bank");
    }

    if (/rocket|dutch[\s-]*bangla/i.test(topHead)) {
      return PROVIDERS.find((p) => p.id === "rocket");
    }
    return { id: "bank", verified: false, fullCheck: false };
  }

  const BKASH_FORBIDDEN = [
    { key: "palmpay", label: "PalmPay / Palm", tid: "adr.11", re: /\bpalm\s*pay\b|\bpalmpay\b/i },
    { key: "shohoz", label: "Shohoz / SahajMobile", tid: "adr.18", re: /\bshohoz\b|\bsahaj\s*mobile\b|\bsahaj\b/i },
    { key: "ambala", label: "Ambala", tid: "adr.22", re: /\bambala\b/i },
    { key: "momo", label: "Momo", tid: "adr.12", re: /\bmomo\b/i },
  ];
  function scanBkashKeywords(lines) {
    const hits = [];
    const full = lines.join("\n");
    for (const kw of BKASH_FORBIDDEN) {
      if (kw.re.test(full)) hits.push({ key: kw.key, label: kw.label, tid: kw.tid });
    }
    return hits;
  }

  const BKASH_STRICT_DATE_RE = /^\d{2}-[A-Za-z]{3}-\d{2,4}\b/;
  const BKASH_ROW_DATE_RE = /^(?:\d{2}-[A-Za-z]{3}-\d{2,4}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2})\b/;

  function parseBkashStructured(structuredRows) {
    if (!Array.isArray(structuredRows) || !structuredRows.length) return null;
    const rows = [];
    let overviewOut = null, overviewIn = null;
    let colMinX = 330, outStart = 340, outEnd = 405, inEnd = 465, chgEnd = 515, sawHeader = false;

    for (let i = 0; i < structuredRows.length; i++) {
      const r = structuredRows[i];
      const txt = r.text || "";
      if (/Cash\s*Out/i.test(txt) && /Cash\s*In/i.test(txt) && /Balance/i.test(txt)) {
        const pOut = r.parts.find((p) => /Cash\s*Out/i.test(p.s));
        const pIn = r.parts.find((p) => /Cash\s*In/i.test(p.s));
        const pChg = r.parts.find((p) => /Charge/i.test(p.s));
        const pBal = r.parts.find((p) => /Balance/i.test(p.s));
        if (pOut && pIn && pBal) {
          sawHeader = true;
          outStart = Math.max(250, pOut.x - 18);
          colMinX = outStart - 10;
          outEnd = (pOut.x + pIn.x) / 2 + 6;
          inEnd = pChg ? (pIn.x + pChg.x) / 2 + 6 : (pIn.x + pBal.x) / 2;
          chgEnd = pChg ? (pChg.x + pBal.x) / 2 + 6 : pBal.x - 12;
        }
      }
      const mOut = /^Total Out:\s*([\d,]+\.\d{2})/i.exec(txt);
      if (mOut) overviewOut = parseAmount(mOut[1]);
      const mIn = /^Total In:\s*([\d,]+\.\d{2})/i.exec(txt);
      if (mIn) overviewIn = parseAmount(mIn[1]);

      // slash / ISO dates are accepted only when the bKash column header (Cash Out | Cash In | Balance) was really seen;
      // otherwise only the classic "05-Aug-26" form is trusted (a bank/other layout must fall back to the line parser)
      const dtPart = r.parts.find((p) => p.x < 95 && (sawHeader ? BKASH_ROW_DATE_RE : BKASH_STRICT_DATE_RE).test(p.s.trim()));
      if (!dtPart) continue;
      const f = findDate(dtPart.s.trim());
      if (!f) continue;

      const nextRow = i + 1 < structuredRows.length ? structuredRows[i + 1] : null;
      const nextHasDate = nextRow && nextRow.parts.some((p) => p.x < 95 && BKASH_ROW_DATE_RE.test(p.s.trim()));
      const nextTxt = nextRow && !nextHasDate ? (nextRow.text || "") : "";
      const detailsCur = r.parts.filter((p) => p.x >= 170 && p.x < colMinX).map((p) => p.s.trim()).join(" ");
      const detailsNext = nextRow && !nextHasDate
        ? nextRow.parts.filter((p) => p.x >= 170 && p.x < colMinX).map((p) => p.s.trim()).join(" ")
        : "";
      const ts = f.ts || parseTimestamp(f.date, `${txt} ${nextTxt}`);
      const trxId = extractTrxId(`${detailsCur} ${detailsNext}`, true);

      let outAmt = 0, inAmt = 0, charge = 0, balance = null;
      for (const p of r.parts) {
        if (p.x < colMinX) continue;
        const val = parseAmount(p.s.trim());
        if (val === null) continue;
        if (p.x >= outStart && p.x < outEnd) outAmt = Math.abs(val);
        else if (p.x >= outEnd && p.x < inEnd) inAmt = Math.abs(val);
        else if (p.x >= inEnd && p.x < chgEnd) charge = val;
        else if (p.x >= chgEnd) balance = val;
      }
      if (outAmt === 0 && inAmt === 0) continue;
      rows.push({
        date: f.date,
        ts,
        trxId,
        in: inAmt,
        out: outAmt,
        charge,
        balance,
        dir: inAmt > 0 ? "in" : "out",
      });
    }
    if (!rows.length) return null;
    return { rows, skipped: 0, overviewOut, overviewIn, isBkashLayout: true };
  }

  const IN_WORDS = /(cash\s*in|received|receive|deposit|add\s*money|credit|cr\b|salary|incoming|from\s|refund|cash-in|card\s*to\s*bkash|bank\s*to\s*bkash|remittance|cashback|reward\s*disbursement|ক্যাশ\s*ইন|জমা)/i;
  const OUT_WORDS = /(cash\s*out|send\s*money|payment|withdraw|debit|dr\b|transfer\s*to|recharge|top\s*up|bill|purchase|cash-out|ক্যাশ\s*আউট|উত্তোলন|পেমেন্ট)/i;
  const MONEY_RE = /-?\d[\d,]*\.\d{1,2}|-?\d{1,3}(?:,\d{3})+|-?\d+/g;

  function lineAmounts(rest) {
    return (rest.match(MONEY_RE) || []).map(parseAmount).filter((v) => v !== null);
  }
  function parseLine(line) {
    const f = findDate(line);
    if (!f) return null;
    const trxId = extractTrxId(line);
    const rest = f.rest
      .replace(/TRX\s*ID:\s*[A-Z0-9]+/gi, " ")
      .replace(/\b[A-Za-z0-9]{8,}\b/g, " ")
      .replace(/\b\d{7,}\b/g, " ")
      .replace(/\b(?:88)?0?1\d{9,10}\b/g, " ");
    const amounts = lineAmounts(rest);
    if (!amounts.length) return null;
    return { date: f.date, ts: f.ts, trxId, amounts, text: line };
  }

  const BANK_SKIP_ROW_RE = /(?:b\s*\/\s*f\s*balance|brought\s*forward|opening\s*balance|closing\s*balance|total\s*withdraw|total\s*deposit|total\s*debit|total\s*credit)/i;

  function parseBankStructured(structuredRows) {
    if (!Array.isArray(structuredRows) || !structuredRows.length) return null;
    let drX = null, crX = null, balX = null;
    for (const r of structuredRows) {
      const txt = r.text || "";
      const hasDr = /\b(?:Withdraw|Debit|Dr)\b/i.test(txt);
      const hasCr = /\b(?:Deposit|Credit|Cr)\b/i.test(txt);
      const hasBal = /\bBalance\b/i.test(txt);
      if (hasDr && hasCr && hasBal) {
        const pDr = r.parts.find((p) => /\b(?:Withdraw|Debit|Dr)\b/i.test(p.s));
        const pCr = r.parts.find((p) => /\b(?:Deposit|Credit|Cr)\b/i.test(p.s));
        const pBal = r.parts.find((p) => /\bBalance\b/i.test(p.s));
        if (pDr && pCr && pBal) {
          drX = pDr.x;
          crX = pCr.x;
          balX = pBal.x;
          break;
        }
      }
    }
    if (drX === null || crX === null || balX === null) return null;

    const minColX = Math.min(drX, crX) - 35;
    const rows = [];
    for (const r of structuredRows) {
      const txt = r.text || "";
      if (BANK_SKIP_ROW_RE.test(txt)) continue;
      const f = findDate(txt);
      if (!f) continue;

      let drAmt = 0, crAmt = 0, balance = null;
      for (const p of r.parts) {
        if (p.x < minColX) continue;
        const val = parseAmount(p.s.trim());
        if (val === null) continue;
        const dDr = Math.abs(p.x - drX);
        const dCr = Math.abs(p.x - crX);
        const dBal = Math.abs(p.x - balX);
        const best = Math.min(dDr, dCr, dBal);
        if (best === dBal) balance = val;
        else if (best === dDr) drAmt = Math.abs(val);
        else if (best === dCr) crAmt = Math.abs(val);
      }
      if (drAmt === 0 && crAmt === 0) continue;
      rows.push({
        date: f.date,
        ts: f.ts,
        trxId: null,
        in: crAmt,
        out: drAmt,
        charge: 0,
        balance,
        dir: crAmt > 0 ? "in" : "out",
      });
    }
    return rows.length ? { rows, skipped: [], overviewOut: null, overviewIn: null, isBkashLayout: false } : null;
  }

  function parseBankRows(lines, structuredRows) {
    const sb = parseBankStructured(structuredRows);
    if (sb) return sb;

    const rows = [], skipped = [];
    let prevBal = null;
    for (const line of lines) {
      const f = findDate(line);
      if (!f) continue;
      const cleaned = f.rest
        .replace(/\b[A-Za-z0-9]{10,}\b/g, " ")
        .replace(/\b\d{7,}\b/g, " ")
        .replace(/\b(?:88)?0?1\d{9,10}\b/g, " ");
      const a = lineAmounts(cleaned);
      if (!a.length) continue;

      if (BANK_SKIP_ROW_RE.test(line)) {
        prevBal = a[a.length - 1];
        continue;
      }

      let crAmt = 0, drAmt = 0, balance = null;
      if (a.length >= 3) {
        const c1 = Math.abs(a[a.length - 3]);
        const c2 = Math.abs(a[a.length - 2]);
        balance = a[a.length - 1];
        if (prevBal !== null) {
          if (Math.abs((prevBal - c1 + c2) - balance) < 0.05) {
            drAmt = c1;
            crAmt = c2;
          } else if (Math.abs((prevBal + c1 - c2) - balance) < 0.05) {
            crAmt = c1;
            drAmt = c2;
          }
        }
        if (crAmt === 0 && drAmt === 0) {
          if (c1 === 0 && c2 > 0) crAmt = c2;
          else if (c2 === 0 && c1 > 0) drAmt = c1;
        }
      } else if (a.length === 2) {
        const amt = Math.abs(a[0]);
        balance = a[1];
        if (/\bcr\b|credit|deposit/i.test(line) && !/\bdr\b|debit|withdraw/i.test(line)) crAmt = amt;
        else if (/\bdr\b|debit|withdraw/i.test(line) && !/\bcr\b|credit|deposit/i.test(line)) drAmt = amt;
        else if (prevBal !== null) {
          if (balance > prevBal + 0.01) crAmt = amt;
          else if (balance < prevBal - 0.01) drAmt = amt;
        }
      } else if (a.length === 1) {
        const amt = Math.abs(a[0]);
        if (/\bcr\b|credit|deposit/i.test(line)) crAmt = amt;
        else if (/\bdr\b|debit|withdraw/i.test(line)) drAmt = amt;
      }

      if (balance !== null) prevBal = balance;
      if (crAmt === 0 && drAmt === 0) {
        skipped.push(line);
        continue;
      }
      rows.push({
        date: f.date,
        ts: f.ts,
        trxId: null,
        in: crAmt,
        out: drAmt,
        charge: 0,
        balance,
        dir: crAmt > 0 ? "in" : "out",
      });
    }
    return { rows, skipped, overviewOut: null, overviewIn: null, isBkashLayout: false };
  }


  /* ------------------------------------------------------------ Nagad "Statement of Account" parser
     Nagad rows look like:  Sl.  DD-Mon-YYYY hh:mm:ss AM  TxnID  Txn Type  Txn with  DEBIT|CREDIT  Amount  Balance
     - Direction comes ONLY from the Dr/Cr word (CREDIT = in, DEBIT = out). Phone numbers / Txn IDs are never read as money.
     - "…SERVICE_FEE" rows (SYSTEM, DEBIT) are Nagad's own charge, not a customer transaction: they are NOT counted in the
       monthly total, they are attached as "charge" to the next real row so the running-balance check still works.
     - Every other Dr/Cr row is counted (Cash In/Out, P2P, Payment, Recharge, Reward ...) as per the SOP "Debit + Credit" rule. */
  const NAGAD_ROW_RE = /^\s*(\d{1,5})\s+(\d{1,2}-[A-Za-z]{3}-\d{4})\s+(\d{1,2}:\d{2}(?::\d{2})?\s*[AP]M)\s+([A-Za-z0-9]{5,20})\s+(.+?)\s+(\S+)\s+(DEBIT|CREDIT)\s+([\d,]+\.\d{1,2})\s+(-?[\d,]+\.\d{1,2})\s*$/i;
  const NAGAD_FEE_RE = /SERVICE[_\s-]*FEE|\bCHARGE\b|\bFEE\b|\bVAT\b/i;
  function parseNagadRows(lines) {
    const rows = [], skipped = [], serials = [];
    let pendingFee = 0, rowLike = 0, generatedAt = null, closingBalance = null, lastBalance = null;
    const footers = []; let accountNo = "", headerSeen = false;
    for (const raw of lines || []) {
      const line = toAscii(raw).replace(/\s+/g, " ").trim();
      const g = /Statement Generation Date\s*:\s*(\d{1,2}-[A-Za-z]{3}-\d{4})\s+(\d{1,2}:\d{2}(?::\d{2})?\s*[AP]M)/i.exec(line);
      if (g) {
        const gd = findDate(g[1]);
        const t = gd ? parseTimestamp(gd.date, g[2]) : null;
        if (t !== null) generatedAt = t - 6 * 3600 * 1000;   // printed in Bangladesh time (UTC+6) -> real UTC instant
      }
      const fm = /\bPage\s+(\d+)\s+of\s*(\d*)\s*$/i.exec(line);
      if (fm) footers.push({ page: +fm[1], total: fm[2] ? +fm[2] : 0 });
      const an = /^Account No\.?\s*:\s*(\d{10,14})\b/i.exec(line);
      if (an) accountNo = an[1];
      if (/^Statement Period\b/i.test(line) || an) headerSeen = true;
      const cbm = /^Card\s+Balance\s*:?\s*(-?[\d,]+\.\d{2})$/i.exec(line);
      if (cbm) closingBalance = parseAmount(cbm[1]);
      if (/\b(DEBIT|CREDIT)\b/i.test(line) && /\b\d{1,2}-[A-Za-z]{3}-\d{4}\b/.test(line)) rowLike++;
      const m = NAGAD_ROW_RE.exec(line);
      if (!m) {
        // a dated line that is not a normal row -> tell the reviewer instead of silently dropping it
        if (/^\d{1,5}\s+\d{1,2}-[A-Za-z]{3}-\d{4}\b/.test(line)) skipped.push(line);
        continue;
      }
      const d = findDate(m[2]);
      if (!d) { skipped.push(line); continue; }
      serials.push(+m[1]);
      const type = m[5], amount = parseAmount(m[8]), balance = parseAmount(m[9]);
      if (amount === null) { skipped.push(line); continue; }
      if (balance !== null) lastBalance = balance;
      const isCredit = /^CREDIT$/i.test(m[7]);
      if (NAGAD_FEE_RE.test(type) && !isCredit) { pendingFee += amount; continue; }
      const ts = parseTimestamp(d.date, m[3]);
      rows.push({
        date: d.date, ts, trxId: m[4], text: line, sl: +m[1], type, with: m[6],
        in: isCredit ? amount : 0, out: isCredit ? 0 : amount,
        charge: pendingFee ? -pendingFee : 0, balance, dir: isCredit ? "in" : "out",
      });
      pendingFee = 0;
    }
    if (!rows.length) return null;
    // "Sl." numbers run 1,2,3 ... without a gap in a genuine statement. A missing number = a row was deleted.
    const uniq = [...new Set(serials)].sort((a, b) => a - b);
    const missing = [];
    for (let i = 1; i < uniq.length; i++) for (let n = uniq[i - 1] + 1; n < uniq[i] && missing.length < 20; n++) missing.push(n);
    if (uniq.length && uniq[0] > 1) for (let n = 1; n < uniq[0] && missing.length < 20; n++) missing.push(n);
    const reliable = rowLike === serials.length && skipped.length === 0;   // every row-looking line was read -> gaps are real
    return {
      rows, skipped, overviewOut: null, overviewIn: null, isBkashLayout: false, isNagadLayout: true,
      nagad: { serialsSeen: serials.length, missingSerials: missing, duplicateSerials: serials.length - uniq.length, reliable, generatedAt, closingBalance, lastBalance, footers, accountNo, headerSeen },
    };
  }
  /* PDF date "D:20261116090652+06'00'" -> real UTC milliseconds (honours the offset; no offset = UTC) */
  function pdfDateMs(s) {
    const m = /D:(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?(\d{2})?\s*(Z|[+-]\d{2}'?(?:\d{2})?'?)?/.exec(s || "");
    if (!m) return null;
    let ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    const z = m[7];
    if (z && z !== "Z") {
      const t = /([+-])(\d{2})'?(\d{2})?/.exec(z);
      if (t) ms -= (t[1] === "-" ? -1 : 1) * ((+t[2]) * 60 + (+(t[3] || 0))) * 60000;
    }
    return ms;
  }

  function parseRows(lines, structuredRows, provider) {
    if (provider && !provider.fullCheck) {
      return parseBankRows(lines, structuredRows);
    }

    if (provider && provider.id === "nagad") {
      const ng = parseNagadRows(lines);
      if (ng) return ng;
      // layout not recognised (OCR text / variant): generic line parser below - NEVER the bKash column parser,
      // it reads the "Txn with" phone numbers as amounts
    } else {
      const bk = parseBkashStructured(structuredRows);
      if (bk) return bk;
    }

    const raw = lines.map(parseLine).filter(Boolean);
    const rows = [], skipped = [];
    let prevBal = null;
    for (const r of raw) {
      let amount, charge = 0, balance = null, dir = null;
      const a = r.amounts;
      if (a.length >= 3 && a[a.length - 2] < 0) {
        amount = Math.abs(a[a.length - 3]);
        charge = a[a.length - 2];
        balance = a[a.length - 1];
      } else if (a.length >= 2) {
        amount = Math.abs(a[a.length - 2]);
        balance = a[a.length - 1];
      } else {
        amount = Math.abs(a[0]);
      }
      if (balance !== null && prevBal !== null) {
        const dIn = Math.abs(prevBal + amount + charge - balance);
        const dOut = Math.abs(prevBal - amount + charge - balance);
        if (dIn < 0.015 && dOut >= 0.015) dir = "in";
        else if (dOut < 0.015 && dIn >= 0.015) dir = "out";
      }
      if (!dir) {
        const i = IN_WORDS.test(r.text), o = OUT_WORDS.test(r.text);
        if (i && !o) dir = "in";
        else if (o && !i) dir = "out";
      }
      if (balance !== null) prevBal = balance;
      if (!dir) { skipped.push(r.text); continue; }
      rows.push({ date: r.date, ts: r.ts, trxId: r.trxId, text: r.text, in: dir === "in" ? amount : 0, out: dir === "out" ? amount : 0, charge, balance, dir });
    }
    return { rows, skipped, overviewOut: null, overviewIn: null, isBkashLayout: false };
  }

  /* ------------------------------------------------------------ SOP money & period check */
  function addDays(isoDate, n) {
    const d = new Date(isoDate + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function monthKey(isoDate) { return isoDate.slice(0, 7); }
  function monthFirst(key) { return key + "-01"; }
  function monthLast(key) {
    const [y, m] = key.split("-").map(Number);
    return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  }
  function prevMonths(appIso, n) {
    const validAppIso = /^\d{4}-\d{2}-\d{2}$/.test(String(appIso || ""))
      ? String(appIso)
      : new Date().toISOString().slice(0, 10);
    let y = +validAppIso.slice(0, 4), m = +validAppIso.slice(5, 7);
    const out = [];
    for (let i = 0; i < n; i++) {
      m -= 1;
      if (m === 0) { m = 12; y -= 1; }
      out.unshift(`${y}-${String(m).padStart(2, "0")}`);
    }
    return out;
  }

  function findStatementPeriod(lines) {
    const head = lines.slice(0, 35);
    for (let i = 0; i < head.length; i++) {
      const s = toAscii(head[i]) + (i + 1 < head.length ? " " + toAscii(head[i + 1]) : "");
      const m = /(?:Statement\s*Period|Statement\s*From\s*(?:Date)?)\s*[:\-]?\s*(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4}|\d{1,2}[\s-][A-Za-z]{3}[\s-]\d{2,4})\s*(?:to|TO|-)\s*(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4}|\d{1,2}[\s-][A-Za-z]{3}[\s-]\d{2,4})/i.exec(s);
      if (m) {
        const d1 = findDate(m[1]), d2 = findDate(m[2]);
        if (d1 && d2) return { start: d1.date, end: d2.date };
      }
    }
    return null;
  }

  function sopCheck(rows, appIso, cfg, lines) {
    const c = Object.assign({}, CONFIG, cfg || {});
    const safeAppIso = /^\d{4}-\d{2}-\d{2}$/.test(String(appIso || ""))
      ? String(appIso)
      : new Date().toISOString().slice(0, 10);
    const months = prevMonths(safeAppIso, c.months);
    const cutoff = addDays(safeAppIso, -c.excludeLastDays);
    const per = Object.fromEntries(months.map((k) => [k, { month: k, in: 0, out: 0, count: 0 }]));
    for (const r of rows) {
      if (r.date > cutoff) continue;
      const p = per[monthKey(r.date)];
      if (p) { p.in += r.in; p.out += r.out; p.count++; }
    }
    const list = months.map((k) => per[k]);
    // Current month so far: counted ONLY when the last 3 months do not reach the amount (owner, 13 Dec)
    const curKey = safeAppIso.slice(0, 7);
    const current = { month: curKey, in: 0, out: 0, count: 0 };
    for (const r of rows) {
      if (r.date <= cutoff && monthKey(r.date) === curKey) { current.in += r.in; current.out += r.out; current.count++; }
    }
    const curTotal = current.in + current.out;
    const best3 = Math.max(0, ...list.map((p) => p.in + p.out));
    const total3Prev = list.reduce((s, p) => s + p.in + p.out, 0);
    let best = best3, usedCurrentForBest = false;
    if (best3 < c.minMonth - c.tolerance && curTotal > best3) { best = curTotal; usedCurrentForBest = true; }
    let total3 = total3Prev, usedCurrentForTotal3 = false;
    if (total3Prev < c.highMrpTx3 - c.tolerance && curTotal > 0) { total3 = total3Prev + curTotal; usedCurrentForTotal3 = true; }
    const activeMonths = list.filter((p) => p.count > 0).length;

    const dates = rows.map((r) => r.date).sort();
    const period = findStatementPeriod(lines || []);
    const spanStart = period ? period.start : (dates[0] || null);
    const spanEnd = period ? period.end : (dates[dates.length - 1] || null);

    let covered = activeMonths;
    if (spanStart && spanEnd) {
      const sMon = spanStart.slice(0, 7), eMon = spanEnd.slice(0, 7);
      const spanned = months.filter((mk) => mk >= sMon && mk <= eMon).length;
      if (spanned > covered) covered = spanned;
    }

    // Standard SOP: prior months count only when the PDF explicitly covers the whole calendar month.
    // The current month is a deliberate partial-month exception (1st of month through the available date),
    // and it qualifies only when its combined activity reaches the minimum threshold.
    let calendarMonthsCovered = 0;
    if (period) {
      let y = Number(period.start.slice(0, 4)), m = Number(period.start.slice(5, 7));
      const ey = Number(period.end.slice(0, 4)), em = Number(period.end.slice(5, 7));
      for (let guard = 0; guard < 24 && (y < ey || (y === ey && m <= em)); guard++) {
        const key = `${y}-${String(m).padStart(2, "0")}`;
        if ((key !== curKey || period.end >= monthLast(key))
            && period.start <= monthFirst(key) && period.end >= monthLast(key)) calendarMonthsCovered++;
        m++; if (m === 13) { m = 1; y++; }
      }
    }
    const currentMonthPartial = Boolean(period && period.start <= monthFirst(curKey)
      && monthKey(period.end) === curKey && period.end <= safeAppIso && period.end < monthLast(curKey));

    // Standard threshold can use only a calendar month fully covered by the PDF,
    // or the explicit current-month-to-date exception. Do not count a high partial
    // transaction total from an older, incomplete month.
    const eligibleFullMonthTotals = list.filter((item) => {
      if (!period) return false;
      const key = item.month;
      return period.start <= monthFirst(key) && period.end >= monthLast(key);
    }).map((item) => item.in + item.out);
    const bestEligibleFullMonth = Math.max(0, ...eligibleFullMonthTotals);
    const bestStandard = Math.max(bestEligibleFullMonth, currentMonthPartial ? curTotal : 0);
    const usedCurrentForStandard = currentMonthPartial && curTotal > bestEligibleFullMonth;

    return {
      months: list,
      best: bestStandard,
      bestEligibleFullMonth,
      eligibleFullMonthCount: eligibleFullMonthTotals.length,
      total3,
      activeMonths,
      covered,
      current,
      best3,
      total3Prev,
      usedCurrentForBest: usedCurrentForStandard,
      usedCurrentForTotal3,
      passMin: bestStandard >= c.minMonth - c.tolerance,
      calendarMonthsCovered,
      currentMonthPartial,
      currentMonthTx: curTotal,
      passHighMrp15k: total3 >= c.highMrpTx3 - c.tolerance,
      passHighMrpExempt30k: total3 >= c.tx3Exempt - c.tolerance,
      excluded: c.excludeLastDays,
      first: dates[0] || null,
      last: dates[dates.length - 1] || null,
      period,
      cutoff,
    };
  }

  /* ------------------------------------------------------------ authenticity & bKash/Nagad checks */
  function balanceCheck(rows) {
    const withBal = rows.filter((r) => r.balance !== null);
    if (withBal.length < 3) return { checked: 0, broken: 0 };
    const asc = withBal[0].date <= withBal[withBal.length - 1].date;
    const seq = asc ? withBal : withBal.slice().reverse();
    let checked = 0, broken = 0;
    for (let i = 1; i < seq.length; i++) {
      checked++;
      const chg = seq[i].charge || 0;
      const exp = seq[i - 1].balance + seq[i].in - seq[i].out + chg;
      if (Math.abs(exp - seq[i].balance) > 0.015) broken++;
    }
    return { checked, broken };
  }

  function validateTransactionIntegrity(rows, period, isBkash) {
    const seen = new Set();
    const duplicates = [];
    const invalidIds = [];
    const outOfPeriod = [];
    let chronoBreaks = 0;

    for (const r of rows) {
      if (r.trxId) {
        const id = String(r.trxId).trim();
        const isNagadFeeRow = !isBkash && /SERVICE[_\s-]*FEE/i.test(r.text || "");
        if (!isNagadFeeRow) {
          if (seen.has(id)) duplicates.push(id);
          else seen.add(id);
        }

        if (isBkash && !/^[A-Z0-9]{10}$/.test(id)) {
          invalidIds.push(id);
        }
      }
      if (period && period.start && period.end && r.date) {
        if (r.date < period.start || r.date > period.end) {
          outOfPeriod.push(r.date);
        }
      }
    }

    const withTs = rows.filter((r) => typeof r.ts === "number");
    if (withTs.length >= 3) {
      const asc = withTs[0].ts <= withTs[withTs.length - 1].ts;
      const seq = asc ? withTs : withTs.slice().reverse();
      for (let i = 1; i < seq.length; i++) {
        if (seq[i].ts < seq[i - 1].ts) chronoBreaks++;
      }
    }

    return {
      totalTrxIds: seen.size,
      duplicates: [...new Set(duplicates)],
      invalidIds: [...new Set(invalidIds)],
      outOfPeriod: [...new Set(outOfPeriod)],
      chronoBreaks,
    };
  }

  const EDITORS = /(photoshop|illustrator|canva|ilovepdf|smallpdf|sejda|pdfescape|pdf24|foxit phantom|acrobat|word|libreoffice|writer|wps|nitro|pdfelement|master pdf|pdf-xchange|pdfsam|pdfcandy|sodapdf|online|fake|gimp|inkscape|affinity)/i;
  const GENUINE_HINT = /(bkash|nagad|rocket|dutch|bangla|bank|jasper|itext|openpdf|crystal|ireport|birt|apache fop|wkhtml|reportlab|pdfkit|dompdf|tcpdf|mpdf|fpdf|chrome|skia|prince)/i;

  function pdfDate(s) {
    const m = /D:(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?(\d{2})?/.exec(s || "");
    return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0))) : null;
  }

  function checkNagadFonts(meta, en) {
    const names = Array.isArray(meta && meta.fontNames) ? meta.fontNames : [];
    if (!names.length) return { checked: false, ok: true, warn: null };
    const clean = names
      .map((n) => String(n).replace(/^\//, "").trim())
      .filter((n) => n && !/^g_d\d+_f\d+$/i.test(n));
    if (!clean.length) return { checked: false, ok: true, warn: null };
    const hasHelv = clean.some((n) => /^([A-Z]{6}\+)?Helvetica$/i.test(n));
    const hasHelvBold = clean.some((n) => /^([A-Z]{6}\+)?Helvetica-Bold$/i.test(n));
    const foreign = clean.filter((n) => !/^(([A-Z]{6}\+)?Helvetica(-Bold|-BoldOblique|-Oblique)?)$/i.test(n));
    if (foreign.length > 0 || !hasHelv || !hasHelvBold) {
      return {
        checked: true,
        ok: false,
        warn: en
          ? `⚠️ Nagad Font Mismatch (Suspected Edited/Fake): Found [${clean.join(", ")}] — genuine Nagad PDFs only use Helvetica, Helvetica-Bold, and Helvetica-BoldOblique.`
          : `⚠️ Nagad ফন্ট অমিল (Edited/Fake সন্দেহ): পাওয়া গেছে [${clean.join(", ")}] — আসল Nagad PDF-এ শুধুমাত্র Helvetica, Helvetica-Bold ও Helvetica-BoldOblique থাকে।`,
      };
    }
    return { checked: true, ok: true, warn: null };
  }

  function parseBkashFontName(value) {
    const raw = String(value || "").replace(/^\/+/, "").trim();
    if (!raw || /^g_d\d+_f\d+$/i.test(raw)) return { raw, ignored: true, allowed: true, family: "" };

    // bKash REAL reference PDFs: a six-uppercase-letter subset prefix is
    // permitted ONLY for Roboto-Regular and Roboto-Bold. Helvetica must be bare.
    const match = /^([A-Z]{6}\+)?(Roboto-Regular|Roboto-Bold|Helvetica)$/.exec(raw);
    if (!match) return { raw, ignored: false, allowed: false, family: raw, prefix: "" };
    const prefix = match[1] || "";
    const family = match[2];
    if (family === "Helvetica" && prefix) {
      return { raw, ignored: false, allowed: false, family, prefix, reason: "Helvetica must not have a subset prefix" };
    }
    return { raw, ignored: false, allowed: true, family, prefix };
  }

  function bkashFontUseLocations(meta, rawName) {
    const pages = Array.isArray(meta && meta.fontUsageByPage) ? meta.fontUsageByPage : [];
    const target = String(rawName || "").replace(/^\/+/, "");
    const out = [];
    for (const page of pages) {
      for (const font of (page && Array.isArray(page.fonts) ? page.fonts : [])) {
        const usedName = String(font.fontName || "").replace(/^\/+/, "");
        if (usedName !== target) continue;
        const samples = (Array.isArray(font.samples) ? font.samples : []).slice(0, 2).map((sample) => {
          const text = String(sample.text || "").replace(/\s+/g, " ").slice(0, 54);
          const xy = sample.x === null || sample.y === null ? "" : ` @ (${sample.x}, ${sample.y})`;
          const size = sample.size === null || sample.size === undefined ? "" : ` ${sample.size}pt`;
          return `“${text}”${xy}${size}`;
        });
        out.push(`Page ${page.page}: ${font.textItems || 0} text item(s)${samples.length ? `; ${samples.join("; ")}` : ""}`);
      }
    }
    return out;
  }

  function bkashFontUsageSummary(meta) {
    const pages = Array.isArray(meta && meta.fontUsageByPage) ? meta.fontUsageByPage : [];
    const grouped = new Map();
    for (const page of pages) {
      for (const font of (page && Array.isArray(page.fonts) ? page.fonts : [])) {
        const parsed = parseBkashFontName(font.fontName);
        if (parsed.ignored || !parsed.allowed || !parsed.family) continue;
        let entry = grouped.get(parsed.family);
        if (!entry) { entry = { pages: [], samples: [] }; grouped.set(parsed.family, entry); }
        entry.pages.push(`P${page.page}:${font.textItems || 0}`);
        for (const sample of (Array.isArray(font.samples) ? font.samples : [])) {
          if (entry.samples.length >= 2) break;
          const text = String(sample.text || "").replace(/\s+/g, " ").slice(0, 42);
          if (!text) continue;
          const xy = sample.x === null || sample.y === null ? "" : ` @ (${sample.x}, ${sample.y})`;
          const size = sample.size === null || sample.size === undefined ? "" : ` ${sample.size}pt`;
          entry.samples.push(`“${text}”${xy}${size}`);
        }
      }
    }
    return [...grouped.entries()].map(([family, entry]) =>
      `${family} [${entry.pages.join(", ")}]${entry.samples.length ? `; e.g. ${entry.samples.join("; ")}` : ""}`
    );
  }

  function checkBkashFonts(meta, en) {
    const names = Array.isArray(meta && meta.fontNames) ? meta.fontNames : [];
    const parsed = [...new Map(names.map(parseBkashFontName).filter((x) => !x.ignored).map((x) => [x.raw, x])).values()];
    if (!parsed.length) return { checked: false, ok: true, tamper: false, warn: null, invalidFonts: [], missingFonts: [] };

    const presentFamilies = new Set(parsed.filter((x) => x.allowed).map((x) => x.family));
    const missingFonts = ["Roboto-Regular", "Roboto-Bold"].filter((font) => !presentFamilies.has(font));
    const invalidFonts = parsed.filter((x) => !x.allowed);
    const ok = invalidFonts.length === 0 && missingFonts.length === 0;
    if (!ok) {
      const details = invalidFonts.map((font) => {
        const uses = bkashFontUseLocations(meta, font.raw);
        return `${font.raw}${font.reason ? ` (${font.reason})` : ""}${uses.length ? ` — ${uses.join("; ")}` : " — PDF font resource detected; text-use position could not be mapped"}`;
      });
      if (missingFonts.length) details.push(`missing required font family: ${missingFonts.join(", ")}`);
      const detailText = details.join(" | ");
      return {
        checked: true,
        ok: false,
        tamper: true,
        invalidFonts: invalidFonts.map((x) => x.raw),
        missingFonts,
        warn: en
          ? `🚫 bKash FONT DIRECT REJECT: font rule failed. Allowed names are Roboto-Regular, Roboto-Bold (optional exact prefix: six uppercase letters +), and unprefixed Helvetica only. ${detailText}`
          : `🚫 bKash ফন্ট নিয়ম ভঙ্গ — সরাসরি REJECT: শুধু Roboto-Regular, Roboto-Bold (প্রয়োজনে ঠিক ৬টি বড় হাতের অক্ষর + prefix) এবং prefix-বিহীন Helvetica গ্রহণযোগ্য। ${detailText}`,
      };
    }
    return { checked: true, ok: true, tamper: false, invalidFonts: [], missingFonts: [], warn: null };
  }

  function signals(meta, rows, bal, provider, parsedInfo, lang, integrity, textLayerProbe) {
    const en = lang === "en";
    const isFull = provider && (provider.id === "bkash" || provider.id === "nagad");
    if (!isFull) {
      return [
        {
          level: "info",
          text: en
            ? "ℹ️ Bank Statement: Only transaction amounts are auto-checked — manually verify account holder name and PDF authenticity."
            : "ℹ️ Bank Statement: শুধুমাত্র লেনদেনের টাকা-পয়সা অটো যাচাই করা হয়েছে — নাম ও PDF authenticity ম্যানুয়ালি চেক করুন।",
        },
      ];
    }

    const out = [];
    const m = meta || {};
    const isBkash = provider.id === "bkash";
    const tool = `${m.producer || ""} ${m.creator || ""}`.trim();

    if (tool && EDITORS.test(tool) && !GENUINE_HINT.test(tool)) {
      out.push({
        level: "warn",
        text: en
          ? `PDF created/modified using "${tool}" — a general editor/converter, not a statement generator.`
          : `PDF বানানো/বদলানো হয়েছে এই tool-এ: "${tool}" — সাধারণ editor/converter, statement system-এর generator নয়।`,
      });
    } else if (isBkash && parsedInfo && parsedInfo.isBkashLayout) {
      const prodOk = /OpenPDF/i.test(m.producer || "") && /bKash/i.test(m.creator || "");
      if (!prodOk) {
        out.push({
          level: "warn",
          text: en
            ? `bKash PDF Producer/Creator mismatch ("${tool || "empty"}") — genuine bKash PDFs use "OpenPDF / bKash Limited".`
            : `bKash PDF-এর Producer/Creator আসল সিস্টেমের সাথে মেলেনি ("${tool || "empty"}") — আসল bKash-এ "OpenPDF / bKash Limited" থাকে।`,
        });
      } else {
        out.push({
          level: "ok",
          text: en
            ? `Genuine bKash Generator matched (${m.producer} / ${m.creator}).`
            : `bKash অরিজিনাল Generator মিলেছে (${m.producer} / ${m.creator})।`,
        });
      }
    } else if (tool && !m.isImageAttachment) {
      out.push({ level: "info", text: `PDF generator: "${tool}"` });
    } else if (!m.isImageAttachment) {
      out.push({ level: "info", text: en ? "No PDF producer metadata found." : "PDF-এ producer তথ্য নেই।" });
    }

    if (provider.id === "nagad" && parsedInfo && parsedInfo.nagad) {
      const ng = parsedInfo.nagad;
      if (ng.missingSerials.length || ng.duplicateSerials) {
        out.push({
          level: "warn",
          tamper: ng.reliable,   // only a hard flag when every row-like line was read; otherwise advisory
          text: en
            ? `⚠️ Nagad Sl. numbers are not continuous${ng.missingSerials.length ? ` — missing Sl. ${ng.missingSerials.slice(0, 8).join(", ")}` : ""}${ng.duplicateSerials ? ` — ${ng.duplicateSerials} repeated Sl.` : ""} (a row may have been deleted/added).`
            : `⚠️ Nagad Sl. নম্বর ধারাবাহিক নয়${ng.missingSerials.length ? ` — নেই: ${ng.missingSerials.slice(0, 8).join(", ")}` : ""}${ng.duplicateSerials ? ` — ${ng.duplicateSerials}টি Sl. repeat` : ""} (কোনো লেনদেন মুছে/যোগ করা হতে পারে)।`,
        });
      } else if (ng.serialsSeen > 2) {
        out.push({ level: "ok", text: en ? `Nagad Sl. numbers are continuous (1–${ng.serialsSeen}).` : `Nagad Sl. নম্বর ১ থেকে ${ng.serialsSeen} পর্যন্ত ধারাবাহিক আছে।` });
      }
      if (ng.closingBalance != null && ng.lastBalance != null) {
        if (Math.abs(ng.lastBalance - ng.closingBalance) > 0.015) {
          out.push({
            level: "warn",   // advisory
            text: en
              ? `⚠️ Closing "Card Balance" (${ng.closingBalance}) does not match the balance of the last transaction row (${ng.lastBalance}).`
              : `⚠️ শেষের "Card Balance" (${ng.closingBalance}) আর সর্বশেষ লেনদেনের balance (${ng.lastBalance}) মেলেনি।`,
          });
        } else {
          out.push({ level: "ok", text: en ? "Closing Card Balance matches the last transaction row." : "শেষের Card Balance সর্বশেষ লেনদেনের balance-এর সাথে মিলেছে।" });
        }
      }
      // Page footer "Page N of M": every page of a genuine statement prints the total; M must equal the real page count
      if (ng.footers && ng.footers.length) {
        const pagesN = Number(m.pages) || 0;
        const bad = ng.footers.filter((f) => !f.total || (pagesN && f.total !== pagesN));
        if (bad.length) {
          out.push({
            level: "warn", tamper: true,
            text: en
              ? `⚠️ Page footer is broken on page ${bad.map((f) => f.page).join(", ")} ("Page ${bad[0].page} of ${bad[0].total || ""}") — a genuine Nagad statement prints "Page N of ${pagesN || "M"}" on every page. The page was edited.`
              : `⚠️ Page ${bad.map((f) => f.page).join(", ")}-এর footer ভাঙা ("Page ${bad[0].page} of ${bad[0].total || ""}") — আসল Nagad statement-এ প্রতি page-এ "Page N of ${pagesN || "M"}" থাকে। Page টি edit করা হয়েছে।`,
          });
        } else if (!pagesN || ng.footers.length === pagesN) {
          out.push({ level: "ok", text: en ? "Page footers are complete (Page N of M)." : "সব page-এর footer ঠিক আছে (Page N of M)।" });
        }
      }
      // "NPSB - MFS TO NAGAD" (money coming in from another MFS): Nagad always prints the account holder's OWN number in "Txn with"
      if (ng.accountNo && Array.isArray(parsedInfo.rows)) {
        const own = String(ng.accountNo).slice(-10);
        const odd = parsedInfo.rows.filter((r) => /NPSB\s*-\s*MFS\s*TO\s*NAGAD/i.test(r.type || "") && String(r.with || "").replace(/\D/g, "").slice(-10) !== own);
        if (odd.length) {
          out.push({
            level: "warn",   // advisory: needs a reviewer's eyes, never rejects by itself
            text: en
              ? `⚠️ "NPSB - MFS TO NAGAD" row(s) Sl. ${odd.slice(0, 6).map((r) => r.sl).join(", ")} show another number in "Txn with" — Nagad prints the account holder's own number (${ng.accountNo}) there. Possible edit.`
              : `⚠️ "NPSB - MFS TO NAGAD" Sl. ${odd.slice(0, 6).map((r) => r.sl).join(", ")}-এর "Txn with"-এ অন্য নম্বর আছে — Nagad এখানে account-holder-এর নিজের নম্বর (${ng.accountNo}) বসায়। Edit-এর সম্ভাবনা।`,
          });
        }
      }
      // Editor fingerprint: genuine Nagad pages are drawn by one generator (iText: "Td ... Tj" on every page).
      // A page that was edited in a PDF editor is re-written ("Tm ... TJ") while untouched pages keep the original style.
      const tops = Array.isArray(m.textOps) ? m.textOps.filter((o) => o.bt >= 20) : [];
      if (tops.length) {
        const tdPages = tops.filter((o) => o.td >= 0.8 * o.bt).map((o) => o.page);
        const tmPages = tops.filter((o) => o.tm >= 0.8 * o.bt).map((o) => o.page);
        if (tmPages.length && tdPages.length) {
          out.push({
            level: "warn",
            tamper: true,
            text: en
              ? `⚠️ Page ${tmPages.join(", ")} was re-written by a PDF editor: its text is drawn differently from page ${tdPages.join(", ")} (untouched Nagad output). The statement has been edited.`
              : `⚠️ Page ${tmPages.join(", ")} কোনো PDF editor দিয়ে নতুন করে লেখা হয়েছে: এর text আঁকার ধরন page ${tdPages.join(", ")} (আসল Nagad output) থেকে আলাদা। Statement edit করা হয়েছে।`,
          });
        } else if (tmPages.length === tops.length) {
          out.push({
            level: "warn",
            text: en
              ? "⚠️ Every page draws its text the way a PDF editor does (not like Nagad's own generator). Check this statement manually."
              : "⚠️ প্রতিটি page-এর text PDF editor-এর ধরনে আঁকা (Nagad-এর নিজস্ব generator-এর মতো নয়)। Statement নিজে যাচাই করুন।",
          });
        } else {
          out.push({ level: "ok", text: en ? "Text layer drawn consistently on every page (no editor re-write found)." : "সব page-এর text একই ধরনে আঁকা (editor দিয়ে নতুন করে লেখার চিহ্ন নেই)।" });
        }
      }
      const created = pdfDateMs(m.creationDate);
      if (ng.generatedAt != null && created != null) {
        const diffMin = Math.abs(created - ng.generatedAt) / 60000;
        if (diffMin > 15) {
          out.push({
            level: "warn",   // advisory only: never rejects by itself
            text: en
              ? `⚠️ "Statement Generation Date" printed in the PDF differs from the PDF creation time by ${Math.round(diffMin)} min — check manually.`
              : `⚠️ PDF-এ লেখা "Statement Generation Date" ও PDF তৈরির সময়ে ${Math.round(diffMin)} মিনিট ফারাক — হাতে যাচাই করুন।`,
          });
        } else {
          out.push({ level: "ok", text: en ? "Statement Generation Date matches the PDF creation time." : "Statement Generation Date ও PDF তৈরির সময় মিলেছে।" });
        }
      }
    }

    if (provider.id === "nagad") {
      const nfc = checkNagadFonts(m, en);
      if (nfc.checked) {
        if (!nfc.ok) out.push({ level: "warn", tamper: true, text: nfc.warn });
        else out.push({
          level: "ok",
          text: en
            ? "Genuine Nagad fonts verified (Helvetica, Helvetica-Bold, Helvetica-BoldOblique)."
            : "Nagad অরিজিনাল ফন্ট যাচাইকৃত (Helvetica, Helvetica-Bold, Helvetica-BoldOblique)।",
        });
      }
    }

    if (isBkash && parsedInfo && parsedInfo.isBkashLayout) {
      const fc = checkBkashFonts(m, en);
      if (fc.checked) {
        if (!fc.ok) out.push({ level: "warn", code: "bkash_font_mismatch", tamper: true, directReject: true, invalidFonts: fc.invalidFonts, missingFonts: fc.missingFonts, text: fc.warn });
        else {
          const usage = bkashFontUsageSummary(m);
          out.push({
            level: "ok",
            code: "bkash_fonts_ok",
            fontUsageByPage: usage,
            text: en
              ? `Genuine bKash font names verified: Roboto-Regular, Roboto-Bold (six-uppercase-letter subset prefix allowed only on these two), and unprefixed Helvetica.${usage.length ? ` Font use by page: ${usage.join(" | ")}` : " Page-level text use details are unavailable."}`
              : `bKash ফন্টের নাম যাচাই হয়েছে: Roboto-Regular, Roboto-Bold (শুধু এই দুইটির আগে ৬টি বড় হাতের অক্ষরের subset prefix চলবে) এবং prefix-বিহীন Helvetica।${usage.length ? ` কোন পৃষ্ঠায় কোথায় ব্যবহার: ${usage.join(" | ")}` : " Page-level text use details পাওয়া যায়নি।"}`,
          });
        }
      } else {
        out.push({ level: "warn", code: "bkash_font_unavailable", reviewRequired: true, text: en ? "bKash font names could not be extracted; font verification is unavailable. Do not treat this as a font pass." : "bKash PDF থেকে font name পড়া যায়নি; font verification সম্ভব হয়নি। এটিকে font pass হিসেবে ধরা যাবে না।" });
      }
      if (parsedInfo.overviewIn !== null && rows && rows.length) {
        const sumIn = rows.reduce((s, r) => s + r.in, 0);
        const sumOut = rows.reduce((s, r) => s + r.out, 0);
        const sumOutWithFee = rows.reduce((s, r) => s + r.out + Math.abs(r.charge || 0), 0);
        const outMatches = parsedInfo.overviewOut === null
          || Math.abs(sumOutWithFee - parsedInfo.overviewOut) <= 0.05
          || Math.abs(sumOut - parsedInfo.overviewOut) <= 0.05;
        if (Math.abs(sumIn - parsedInfo.overviewIn) > 0.05 || !outMatches) {
          // NOT a reject: the Overview totals can differ from the rows for harmless reasons (a row the reader missed,
          // fee / cashback counted another way). Show exactly WHERE it differs so the reviewer can check by hand.
          const f = (n) => Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
          const bestOut = parsedInfo.overviewOut === null ? sumOut
            : (Math.abs(sumOutWithFee - parsedInfo.overviewOut) <= Math.abs(sumOut - parsedInfo.overviewOut) ? sumOutWithFee : sumOut);
          const hint = (diff, key) => {
            const d = Math.abs(diff);
            const hit = (rows || []).find((r) => Math.abs((r[key] || 0) - d) <= 0.05 && d > 0.05);
            if (!hit) return "";
            return diff > 0
              ? (en ? ` (a row of ৳${f(d)} dated ${hit.date} may be counted twice / extra)` : ` (${hit.date}-এর ৳${f(d)}-এর একটি সারি দুইবার/বাড়তি ধরা হয়ে থাকতে পারে)`)
              : "";
          };
          const where = [];
          const dIn = sumIn - parsedInfo.overviewIn;
          if (Math.abs(dIn) > 0.05) {
            where.push(en
              ? `Total In: Overview ৳${f(parsedInfo.overviewIn)} vs rows ৳${f(sumIn)} (${dIn > 0 ? "rows are higher" : "rows are lower — a row may be missing from the reading"} by ৳${f(Math.abs(dIn))})${hint(dIn, "in")}`
              : `Total In: Overview ৳${f(parsedInfo.overviewIn)}, লেনদেনের যোগফল ৳${f(sumIn)} (${dIn > 0 ? "যোগফল বেশি" : "যোগফল কম — কোনো সারি পড়া বাদ পড়তে পারে"}, পার্থক্য ৳${f(Math.abs(dIn))})${hint(dIn, "in")}`);
          }
          if (!outMatches) {
            const dOut = bestOut - parsedInfo.overviewOut;
            where.push(en
              ? `Total Out: Overview ৳${f(parsedInfo.overviewOut)} vs rows ৳${f(bestOut)} (${dOut > 0 ? "rows are higher" : "rows are lower — a row may be missing from the reading"} by ৳${f(Math.abs(dOut))})${hint(dOut, "out")}`
              : `Total Out: Overview ৳${f(parsedInfo.overviewOut)}, লেনদেনের যোগফল ৳${f(bestOut)} (${dOut > 0 ? "যোগফল বেশি" : "যোগফল কম — কোনো সারি পড়া বাদ পড়তে পারে"}, পার্থক্য ৳${f(Math.abs(dOut))})${hint(dOut, "out")}`);
          }
          out.push({
            level: "warn",
            text: en
              ? `⚠️ Overview Total In/Out ≠ sum of the rows — ${where.join("; ")}. This is NOT a reject (${(rows || []).length} rows were read): check this statement by hand — a row the reader missed, fee/cashback counted differently, or edited figures.`
              : `⚠️ Overview-এর Total In/Out আর লেনদেনের যোগফল মেলেনি — ${where.join("; ")}। এটা reject নয় (${(rows || []).length}টি সারি পড়া হয়েছে): নিজে একবার দেখে নিন — reader কোনো সারি মিস করেছে, fee/cashback আলাদা ভাবে ধরা হয়েছে, অথবা সংখ্যা বদলানো হয়েছে কি না।`,
          });
        } else {
          out.push({
            level: "ok",
            text: en
              ? "Overview Total In / Total Out matches all transaction rows accurately."
              : "Overview Total In / Total Out এবং সব লেনদেনের যোগফল হুবহু মিলেছে।",
          });
        }
      }
    }

    if (integrity) {
      if (integrity.duplicates.length > 0) {
        out.push({
          level: "warn",
          text: en
            ? `⚠️ Duplicate Transaction ID detected (${integrity.duplicates.join(", ")}) — rows may have been copied/edited.`
            : `⚠️ ডুপ্লিকেট Transaction ID পাওয়া গেছে (${integrity.duplicates.join(", ")}) — লেনদেন কপি/এডিট করা হয়ে থাকতে পারে।`,
        });
      } else if (integrity.totalTrxIds > 0) {
        out.push({
          level: "ok",
          text: en
            ? `All ${integrity.totalTrxIds} Transaction IDs are unique.`
            : `সবগুলো (${integrity.totalTrxIds}টি) Transaction ID ইউনিক আছে।`,
        });
      }

      if (integrity.invalidIds.length > 0) {
        out.push({
          level: "warn",
          text: en
            ? `⚠️ Invalid bKash TrxID format (${integrity.invalidIds.slice(0, 3).join(", ")}) — genuine IDs must be 10 uppercase alphanumeric characters.`
            : `⚠️ অস্বাভাবিক bKash TrxID ফরম্যাট (${integrity.invalidIds.slice(0, 3).join(", ")}) — আসল ID ১০ অক্ষরের ক্যাপিটাল লেটার ও সংখ্যা হতে হয়।`,
        });
      }

      if (integrity.chronoBreaks > 0) {
        out.push({
          level: "warn",
          text: en
            ? `⚠️ Chronological order broken in ${integrity.chronoBreaks} place(s) — transaction timestamps are out of sequence.`
            : `⚠️ লেনদেনের সময়ের ধারাবাহিকতা (Chronological order) ${integrity.chronoBreaks} জায়গায় ভেঙেছে — তারিখ/সময় এডিট হয়ে থাকতে পারে।`,
        });
      }

      if (integrity.outOfPeriod.length > 0) {
        out.push({
          level: "warn",
          text: en
            ? `⚠️ Found ${integrity.outOfPeriod.length} transaction date(s) outside the declared Statement Period (${integrity.outOfPeriod.join(", ")}).`
            : `⚠️ Statement Period-এর বাইরের তারিখের লেনদেন পাওয়া গেছে (${integrity.outOfPeriod.join(", ")})।`,
        });
      }
    }

    const c = pdfDate(m.creationDate), d = pdfDate(m.modDate);
    if (c && d && Math.abs(d - c) > 120000) {
      out.push({
        level: "warn",
        text: en
          ? "PDF was modified after creation — CreationDate and ModDate differ."
          : "PDF তৈরির পর পরে আবার বদলানো (modified) হয়েছে — metadata-র তারিখ আলাদা।",
      });
    }
    if (m.revisions > 1) {
      out.push({
        level: "warn",
        text: en
          ? `PDF has ${m.revisions} save revisions — may have been edited after generation.`
          : `PDF-এ ${m.revisions}টি save-revision আছে — তৈরির পর edit হয়ে থাকতে পারে।`,
      });
    }
    if (bal && bal.checked >= 3) {
      if (bal.broken > 0) {
        out.push({
          level: "warn",
          text: en
            ? `Running balance mismatch in ${bal.broken}/${bal.checked} rows (prev balance ± amount + fee ≠ new balance).`
            : `Balance হিসাব মেলেনি ${bal.broken}/${bal.checked} জায়গায় (আগের balance ± amount + fee ≠ নতুন balance)। Edit হয়ে থাকতে পারে।`,
        });
      } else {
        out.push({
          level: "ok",
          text: en
            ? `Running balance verified across ${bal.checked} rows.`
            : `Balance হিসাব ${bal.checked}টি row-তে ঠিকঠাক মিলেছে।`,
        });
      }
    } else if (rows && rows.length) {
      out.push({
        level: "info",
        text: en
          ? "Fewer than 3 running balance rows available for sequential balance verification."
          : "Running balance ৩টির কম হওয়ায় ধারাবাহিক balance যাচাই করা যায়নি।",
      });
    }
    if (!m.isImageAttachment && m.textChars !== undefined && m.textChars < 40) {
      out.push({
        level: "warn",
        text: en
          ? "Almost no selectable text in PDF — may be a scanned image."
          : "PDF-এ প্রায় কোনো লেখা নেই — scan/ছবি হতে পারে।",
      });
    }
    if (isBkash && parsedInfo && parsedInfo.isBkashLayout) {
      const fontNames = Array.isArray(m.fontNames) ? m.fontNames : [];
      const foreignFonts = [...new Set(fontNames.map(parseBkashFontName).filter((font) => !font.ignored && !font.allowed).map((font) => font.raw))];
      const producerOk = /OpenPDF/i.test(m.producer || "") && /bKash/i.test(m.creator || "");
      const created = pdfDate(m.creationDate), modified = pdfDate(m.modDate);
      const metadataChanged = Boolean(created && modified && Math.abs(modified.getTime() - created.getTime()) > 120000);
      const pageOps = Array.isArray(m.textOps) ? m.textOps : [];
      const pagePatternSet = new Set(pageOps.map((x) => `${Number(x.td || 0) > 0 ? "td" : "no-td"}:${Number(x.tm || 0) > 0 ? "tm" : "no-tm"}`));
      const structuralInconsistency = pagePatternSet.size > 1;
      const categories = [];
      let score = 0;
      if (!producerOk) { score += 2; categories.push("producer_creator_mismatch"); }
      if (foreignFonts.length) { score += 2; categories.push("nonstandard_font_family"); }
      if (metadataChanged) { score += 1; categories.push("creation_modification_date_gap"); }
      if (structuralInconsistency) { score += 1; categories.push("page_text_operator_pattern_variation"); }
      const combined = score >= 3 && categories.length >= 2;
      out.push({
        level: combined ? "warn" : score ? "warn" : "info",
        reviewRequired: combined,
        forensicScore: score,
        forensicCategories: categories,
        textLayerExtraction: { textChars: Number(m.textChars || 0), fontCount: fontNames.length,
          transactionRows: textLayerProbe ? textLayerProbe.transactionRows : 0,
          extractedDescriptionRows: textLayerProbe ? textLayerProbe.extractedDescriptionRows : 0,
          checkedFirstRows: textLayerProbe ? textLayerProbe.checkedFirstRows : 0,
          extractedInFirstRows: textLayerProbe ? textLayerProbe.extractedInFirstRows : 0,
          note: "PDF.js text extraction only. This does NOT test mouse drag-selection and is NOT a fraud signal." },
        text: en
          ? `bKash combined forensic assessment: score ${score}; signals [${categories.join(", ") || "none"}]. ${combined ? "Multiple independent indicators require manual reviewer confirmation." : "No combined high-risk threshold reached; inspect individual warnings."}`
          : `bKash combined forensic assessment: score ${score}; signals [${categories.join(", ") || "নেই"}]। ${combined ? "একাধিক independent signal পাওয়া গেছে—reviewer confirmation প্রয়োজন।" : "Combined high-risk threshold পূরণ হয়নি; পৃথক warning যাচাই করুন।"}`,
      });
    }
    return out;
  }

  /* ------------------------------------------------------------ holder name & relation check */
  const NAME_LABEL = /(?:^|\b)(?<!bank\s)(?<!branch\s)(?<!father\s)(?<!father's\s)(?<!mother\s)(?<!mother's\s)(?<!company\s)(?<!merchant\s)(?<!agent\s)(account\s*name|customer\s*name|name\s*of\s*account|account\s*holder|holder\s*name|applicant\s*name|name|নাম)\s*[:\-]\s*(.*)$/i;
  function findHolderName(lines) {
    const top = lines.slice(0, 30);
    for (let i = 0; i < top.length; i++) {
      const l = toAscii(top[i]).trim();
      const m = NAME_LABEL.exec(l);
      if (m) {
        let n = m[2].replace(/\s{2,}.*/, "").trim();
        if (!n && i + 1 < top.length) {
          n = toAscii(top[i + 1]).replace(/\s{2,}.*/, "").trim();
        }
        if (n && n.length >= 3 && !/^(Statement|Account|Customer|Active|Status|Date|Period|Bank|Branch)/i.test(n)) return n;
      }
      if (/^bKash Statement$/i.test(l)) {
        for (let j = i + 1; j <= Math.min(i + 4, top.length - 1); j++) {
          const cand = toAscii(top[j]).trim();
          if (!cand || /^(User Type|Statement Period|bKash Account|Issue Date|Overview|16247|www\.)/i.test(cand)) continue;
          if (/^[A-Za-z.\s]{3,60}$/.test(cand)) return cand;
        }
      }
      const mNagadInline = /^([A-Za-z][A-Za-z.\s]{2,55}?)\s+Statement Generation Date\b/i.exec(l);
      if (mNagadInline) {
        const cand = mNagadInline[1].trim();
        if (cand && !/\b(Statement|Account|Registration|Last KYC|DHAKA|BANANI|GULSHAN|MIRPUR|UTTARA|ROAD|HOUSE|AVENUE|DELTA|Page|Sl)\b/i.test(cand)) {
          return cand;
        }
      }
      if (/^Statement Generation Date\b/i.test(l) || /^Statement Period\b/i.test(l)) {
        for (let j = Math.max(0, i - 1); j <= Math.min(i + 1, top.length - 1); j++) {
          const cand = toAscii(top[j]).split(/\s{2,}/)[0].trim();
          if (!cand || /\b(Statement|Account|Registration|Last KYC|DHAKA|BANANI|GULSHAN|MIRPUR|UTTARA|ROAD|HOUSE|AVENUE|DELTA|Page|Sl)\b/i.test(cand)) continue;
          if (/^[A-Za-z][A-Za-z.\s]{2,55}$/.test(cand) && cand.split(/\s+/).length >= 2) return cand;
        }
      }
    }
    for (const l of lines.slice(-10)) {
      const mBk = /bKash Statement\s*-\s*([A-Za-z.\s]{3,60})$/i.exec(toAscii(l).trim());
      if (mBk) return mBk[1].trim();
    }
    return null;
  }

  /* Nagad prints the account number in the header. The statement must belong to the Customer's or the Guarantor's number -
     any other number is not acceptable (stm.29). phones = { customer, guarantor } - compared on this computer only. */
  function checkAccountNumber(accountNo, phones, lang, holderStatus) {
    const en = lang === "en";
    const last10 = (v) => String(v || "").replace(/\D/g, "").slice(-10);
    const acc = last10(accountNo);
    const c = last10(phones && phones.customer), g = last10(phones && phones.guarantor);
    const none = { status: "unknown", ok: null, returnTid: null, text: "" };
    if (!acc || acc.length < 10) return none;
    // Customer's own statement must use the Customer's application number.
    if (holderStatus === "ok_customer") {
      if (!c) return { status: "no_phones", ok: null, returnTid: null, text: en ? "Customer phone unavailable; account number not compared." : "Customer-এর ফোন নম্বর পাওয়া যায়নি — account no. মেলানো হয়নি।" };
      if (acc === c) return { status: "customer", ok: true, returnTid: null, text: en ? "✅ Customer statement account number matches the Customer application number." : "✅ Customer-এর নিজের statement-এর account number Customer-এর application নম্বরের সঙ্গে মিলেছে।" };
      return { status: "holder_number_mismatch", ok: false, returnTid: "stm.31", text: en ? "❌ Customer's own statement account number must match the Customer application number." : "❌ Customer-এর নিজের statement হলে account number অবশ্যই Customer-এর application নম্বরের সঙ্গে মিলতে হবে।" };
    }
    // First-blood / spouse statement: its printed account number may match EITHER application slot.
    if (holderStatus === "ok_guarantor_fb" || holderStatus === "return_father_overage" || holderStatus === "return_father_guarantor") {
      if (!c && !g) return { status: "no_phones", ok: null, returnTid: null, text: en ? "Customer/Guarantor phones unavailable; account number not compared." : "Customer/Guarantor-এর ফোন নম্বর পাওয়া যায়নি — account no. মেলানো হয়নি।" };
      if (acc === c || acc === g) {
        const matched = acc === c ? "Customer" : "Guarantor";
        return { status: "family_application_match", ok: true, returnTid: null, text: en ? `✅ First-blood / spouse statement account number matches the ${matched} application number.` : `✅ First-blood / spouse statement-এর account number ${matched}-এর application নম্বরের সঙ্গে মিলেছে।` };
      }
      return { status: "holder_number_mismatch", ok: false, returnTid: "stm.31", text: en ? "❌ First-blood / spouse statement account number must match either the Customer or Guarantor application number." : "❌ First-blood / spouse statement-এর account number Customer অথবা Guarantor-এর application নম্বর—যেকোনো একটির সঙ্গে মিলতে হবে।" };
    }
    if (!c && !g) return none;
    if (acc === c || acc === g) return { status: acc === c ? "customer" : "guarantor", ok: true, returnTid: null, text: en ? "✅ Statement account number matches an application number." : "✅ Statement-এর account number application-এর একটি নম্বরের সঙ্গে মিলেছে।" };
    return { status: "other", ok: false, returnTid: "stm.29", text: en ? "❌ Statement account number is neither the Customer's nor the Guarantor's application number." : "❌ Statement-এর account number Customer অথবা Guarantor কারো application নম্বরের সঙ্গে মেলেনি।" };
  }

  // A genuine bKash statement is locked with its OWN account number as the password. If the file opened with a different
  // number (the customer's), the account number printed inside is not the number it was locked with -> re-created / re-locked file.
  function checkPasswordMatch(meta, accountNo, lang, provider) {
    const en = lang === "en";
    const last10 = (v) => String(v || "").replace(/\D/g, "").slice(-10);
    const pw = last10(meta && meta.unlockedWith), acc = last10(accountNo);
    if (!provider || provider.id !== "bkash" || pw.length < 10 || acc.length < 10) return null;   // no phone-number password -> nothing to compare
    if (pw === acc) {
      return { ok: true, text: en ? `✅ The PDF opened with its own account number (${accountNo}).` : `✅ PDF নিজের account number (${accountNo}) দিয়েই খুলেছে।` };
    }
    return {
      ok: false,
      tamper: true,
      text: en
        ? `❌ This PDF opened with ${meta.unlockedWith}, but the account number printed inside is ${accountNo}. A genuine bKash statement opens ONLY with its own account number, so this file was re-created / re-locked. FAKE.`
        : `❌ এই PDF ${meta.unlockedWith} নম্বর দিয়ে খুলেছে, অথচ ভেতরে account number ${accountNo}। আসল bKash statement শুধু তার নিজের account number দিয়েই খোলে — তাই এই ফাইল নতুন করে বানানো / আবার lock করা। ভুয়া।`,
    };
  }

  function evaluateHolder(holder, customerName, guarantorName, guarantorRelation, provider, relationCheck, lang, opts) {
    const en = lang === "en";
    const isFull = !provider || provider.id === "bkash" || provider.id === "nagad";
    if (!isFull) {
      return {
        status: "manual_bank",
        match: null,
        returnTid: null,
        text: holder
          ? (en
              ? `ℹ️ Bank Statement (Name: "${holder}"): Verify holder name and PDF authenticity manually.`
              : `ℹ️ Bank Statement (নাম: "${holder}"): নাম ও authenticity ম্যানুয়ালি যাচাই করতে হবে।`)
          : (en
              ? "ℹ️ Bank Statement: Verify holder name and PDF authenticity manually."
              : "ℹ️ Bank Statement: নাম ও authenticity ম্যানুয়ালি যাচাই করতে হবে।"),
      };
    }

    if (!holder && provider && provider.id === "nagad" && opts && opts.nagadHeaderSeen) {
      // Nagad statement header was read but it carries no account-holder name -> company rule: ask BP for the app video (stm.19)
      return {
        status: "return_name_missing",
        match: null,
        returnTid: "stm.19",
        text: en
          ? "❌ RETURN (stm.19): The Nagad statement shows no account-holder name — ask BP for the Nagad app video + the e-mail screen recording."
          : "❌ RETURN (stm.19): Nagad statement-এ account-holder-এর নাম নেই — BP-কে Nagad অ্যাপের ভিডিও + ইমেইল screen-record দিতে বলুন।",
      };
    }
    if (!holder) {
      return {
        status: "unknown",
        text: en
          ? "Account holder name could not be extracted from statement."
          : "Statement থেকে account-holder-এর নাম পাওয়া যায়নি।",
      };
    }
    const custMatch = customerName ? strictNameMatch(customerName, holder) : null;
    if (custMatch && custMatch.ok) {
      const extra = custMatch.note ? ` (${custMatch.note})` : "";
      return {
        status: "ok_customer",
        match: custMatch,
        returnTid: null,
        text: en
          ? `✅ Matched with Customer name — "${holder}"${extra}`
          : `✅ Customer-এর নামের সাথে নাম মিলেছে — "${holder}"${extra}`,
      };
    }
    const fatherMatch = opts && opts.customerFather ? strictNameMatch(opts.customerFather, holder) : null;
    if (fatherMatch && fatherMatch.ok) {
      const fatherAge = Number(opts && opts.statementHolderAge);
      if (!Number.isFinite(fatherAge) || fatherAge <= 0) {
        return { status: "needs_holder_age", match: fatherMatch, returnTid: null, text: en ? `Statement holder matches the Customer's father ("${holder}"). Enter the father's age from his NID to apply the over-65 rule.` : `Statement-এর নাম Customer-এর বাবার সঙ্গে মিলেছে ("${holder}")। ৬৫ বছরের বেশি বয়সের নিয়ম যাচাই করতে বাবার NID দেখে বয়স লিখুন।` };
      }
      if (fatherAge > 65 && ["mother", "brother", "sister"].includes(guarantorRelation)) {
        return { status: "ok_guarantor_fb", match: fatherMatch, returnTid: null, fatherOverAge: true, text: en ? `✅ Statement belongs to the Customer's father (${fatherAge}). He is over 65; submit his NID in On-site Photos and keep an eligible alternate first-blood Guarantor.` : `✅ Statement Customer-এর বাবার (${fatherAge})। বয়স ৬৫-এর বেশি; বাবার NID On-site Photos-এ দিন এবং মা/ভাই/বোনকে Guarantor রাখুন।` };
      }
      if (fatherAge > 65) {
        return { status: "return_father_overage", match: fatherMatch, returnTid: "stm.13", text: en ? "Father is over 65. Submit his NID in On-site Photos and change the Guarantor to mother/brother/sister." : "বাবার বয়স ৬৫ বছরের বেশি। তাঁর NID On-site Photos-এ জমা দিন এবং Guarantor হিসেবে মা/ভাই/বোনকে দিন।" };
      }
      if (guarantorRelation !== "father") {
        return { status: "return_father_guarantor", match: fatherMatch, returnTid: "stm.27", text: en ? "Father's statement requires father as Guarantor when he is 65 or younger." : "বাবার বয়স ৬৫ বা কম হলে তাঁর statement-এর জন্য বাবাকেই Guarantor করতে হবে।" };
      }
    }

    const guarMatch = guarantorName ? strictNameMatch(guarantorName, holder) : null;
    if (guarMatch && guarMatch.ok) {
      const extra = guarMatch.note ? ` (${guarMatch.note})` : "";
      if (ALLOWED_GUARANTOR_RELATIONS.has(guarantorRelation)) {
        if (relationCheck && relationCheck.ok === false && relationCheck.returnTid) {
          return {
            status: "return_relation_mismatch",
            match: guarMatch,
            returnTid: relationCheck.returnTid,
            text: en
              ? `❌ RETURN (${relationCheck.returnTid}): Statement is in Guarantor's name ("${holder}")${extra}, but relationship verification failed — ${relationCheck.text}`
              : `❌ RETURN (${relationCheck.returnTid}): Statement Guarantor-এর নামে ("${holder}")${extra}, কিন্তু সম্পর্ক যাচাইয়ে সমস্যা — ${relationCheck.text}`,
          };
        }
        const relLabel = guarantorRelation === "spouse" ? "Wife / Spouse" : `${guarantorRelation} — First Blood`;
        return {
          status: "ok_guarantor_fb",
          match: guarMatch,
          returnTid: null,
          text: en
            ? `✅ Matched with Guarantor (${relLabel}) name — "${holder}"${extra}`
            : `✅ Guarantor (${relLabel})-এর নামের সাথে নাম মিলেছে — "${holder}"${extra}`,
        };
      }
      return {
        status: "return_non_fb",
        match: guarMatch,
        returnTid: "stm.28",
        text: en
          ? `❌ RETURN (stm.28): Statement is in Guarantor's name ("${holder}"), which is not First Blood (Father/Mother/Son/Daughter/Brother/Sister) or Wife.`
          : `❌ RETURN (stm.28): Statement-টি Guarantor-এর নামে ("${holder}"), কিন্তু রক্তের সম্পর্ক (বাবা/মা/ছেলে/মেয়ে/ভাই/বোন) বা Wife নয় — গ্রহণযোগ্য নয়।`,
      };
    }
    if (customerName || guarantorName) {
      const whyCust = custMatch && custMatch.problem ? (en ? `Customer check: ${custMatch.problem}` : `Customer তুলনা: ${custMatch.problem}`) : "";
      const whyGuar = guarMatch && guarMatch.problem ? (en ? `Guarantor check: ${guarMatch.problem}` : `Guarantor তুলনা: ${guarMatch.problem}`) : "";
      const detail = [whyCust, whyGuar].filter(Boolean).join(" | ");
      return {
        status: "return_other",
        match: custMatch,
        returnTid: "stm.28",
        text: en
          ? `❌ RETURN (stm.28): Statement name ("${holder}") did not match — ${detail}`
          : `❌ RETURN (stm.28): Statement-এর নাম ("${holder}") মেলেনি — ${detail}`,
      };
    }
    return {
      status: "no_input",
      text: en
        ? `Statement name: "${holder}" (Enter Customer/Guarantor name to compare).`
        : `Statement-এ নাম: "${holder}" (Customer/Guarantor নাম দিলে মিলিয়ে দেখা হবে)।`,
    };
  }

  function optsHolderRelation(holder, customerFather) {
    if (holder && customerFather) { const m = strictNameMatch(customerFather, holder); if (m && m.ok) return "father"; }
    return "";
  }

  function probeBkashTextLayerRows(structuredRows, provider) {
    if (!provider || provider.id !== "bkash" || !Array.isArray(structuredRows) || !structuredRows.length) {
      return { status: "unavailable", transactionRows: 0, extractedDescriptionRows: 0, note: "Structured bKash text rows are unavailable." };
    }
    let detailEnd = 330;
    for (const row of structuredRows) {
      const parts = row.parts || [];
      if (/Cash\s*Out/i.test(row.text || "") && /Cash\s*In/i.test(row.text || "") && /Balance/i.test(row.text || "")) {
        const out = parts.find((x) => /Cash\s*Out/i.test(x.s || ""));
        const incoming = parts.find((x) => /Cash\s*In/i.test(x.s || ""));
        if (out && incoming) detailEnd = Math.max(180, (out.x + incoming.x) / 2 + 6);
        break;
      }
    }
    const dateRows = structuredRows.filter((row) => (row.parts || []).some((part) =>
      Number(part.x) < 95 && BKASH_ROW_DATE_RE.test(String(part.s || "").trim())));
    if (!dateRows.length) return { status: "unavailable", transactionRows: 0, extractedDescriptionRows: 0,
      note: "No bKash transaction date rows could be identified in the structured text layer." };
    const extractedDescriptionRows = dateRows.filter((row) => (row.parts || []).some((part) =>
      Number(part.x) >= 150 && Number(part.x) < detailEnd && /[A-Za-z\u0980-\u09FF]/.test(String(part.s || "")))).length;
    const checkedRows = Math.min(5, dateRows.length);
    const extractedInFirstFive = dateRows.slice(0, checkedRows).filter((row) => (row.parts || []).some((part) =>
      Number(part.x) >= 150 && Number(part.x) < detailEnd && /[A-Za-z\u0980-\u09FF]/.test(String(part.s || "")))).length;
    return {
      status: dateRows.length >= 4 ? "measured" : "insufficient_rows",
      transactionRows: dateRows.length,
      extractedDescriptionRows,
      checkedFirstRows: checkedRows,
      extractedInFirstRows: extractedInFirstFive,
      note: "PDF.js text extraction only; this does NOT test whether a reviewer can mouse-select individual names.",
    };
  }

  /* ------------------------------------------------------------ whole analysis */
  function analyze(input) {
    const lang = input.lang || "bn";
    const lines = input.lines || [];
    const provider = detectProvider(lines, input.meta);
    const isFull = provider.id === "bkash" || provider.id === "nagad";
    const parsed = parseRows(lines, input.structuredRows, provider);
    const sop = sopCheck(parsed.rows, input.appDate, input.cfg, lines);
    const bal = isFull ? balanceCheck(parsed.rows) : { checked: 0, broken: 0 };
    const integrity = isFull ? validateTransactionIntegrity(parsed.rows, sop.period, provider.id === "bkash") : null;
    const holder = findHolderName(lines);
    const textLayerProbe = probeBkashTextLayerRows(input.structuredRows, provider);
    const custPreliminary = isFull && input.customerName && holder ? strictNameMatch(input.customerName, holder) : null;
    const stmtNameMismatch = Boolean(isFull && holder && input.customerName && !(custPreliminary && custPreliminary.ok));
    const relationCheck = input.guarantorRelation
      ? verifyGuarantorRelation({
          relation: input.guarantorRelation,
          statementNameMismatch: stmtNameMismatch,
          customerName: input.customerName,
          customerFather: input.customerFather,
          customerMother: input.customerMother,
          customerHusband: input.customerHusband,
          guarantorName: input.guarantorName,
          guarantorFather: input.guarantorFather,
          guarantorMother: input.guarantorMother,
          guarantorHusband: input.guarantorHusband,
          spouseProof: input.spouseProof,
        })
      : null;
    const nagadHeaderSeen = Boolean(parsed.nagad && parsed.nagad.headerSeen);
    const holderCheck = evaluateHolder(holder, input.customerName, input.guarantorName, input.guarantorRelation, provider, relationCheck, lang, {
      nagadHeaderSeen, customerFather: input.customerFather, statementHolderAge: input.statementHolderAge,
    });
    let accountNo = (parsed.nagad && parsed.nagad.accountNo) || "";
    if (!accountNo && provider.id === "bkash") {
      for (const l of lines.slice(0, 30)) {
        const m = /bKash\s*Account\s*Number\s*:?\s*(\+?(?:88)?0?1\d{9})/i.exec(toAscii(l));
        if (m) { accountNo = m[1]; break; }
      }
    }
    const passwordCheck = checkPasswordMatch(input.meta, accountNo, lang, provider);
    const accountCheck = checkAccountNumber(accountNo, input.phones || {}, lang, holderCheck.status);
    const forbiddenHits = isFull ? scanBkashKeywords(lines) : [];

    return {
      provider,
      isFullCheck: isFull,
      holder,
      name: isFull && input.customerName && holder ? strictNameMatch(input.customerName, holder) : null,
      holderCheck,
      nagadHeaderSeen,
      accountNo,
      accountCheck,
      relationCheck,
      forbiddenHits,
      rows: parsed.rows.length,
      skipped: parsed.skipped,
      sop,
      statementHolderRelation: holderCheck.status === "ok_customer" ? "customer" : (optsHolderRelation(holder, input.customerFather) || ""),
      balance: bal,
      integrity,
      passwordCheck,
      textLayerProbe,
      manualNameSelectionCheck: provider.id === "bkash" ? {
        required: true,
        attempts: 4,
        instruction: "Open the original statement in a PDF viewer and try to mouse-select/copy the name or counterparty portion of 4–5 individual transaction rows. Record pass/fail per row. PDF.js text extraction is not a substitute for this manual interaction test.",
        autoReject: false,
      } : null,
      signals: signals(input.meta, parsed.rows, bal, provider, parsed, lang, integrity, textLayerProbe)
        .concat(passwordCheck ? [{ level: passwordCheck.ok ? "ok" : "warn", tamper: passwordCheck.ok ? undefined : true, text: passwordCheck.text }] : []),
    };
  }

  return {
    CONFIG,
    FIRST_BLOOD,
    ALLOWED_GUARANTOR_RELATIONS,
    nameMatch,
    strictNameMatch,
    relationNameMatch,
    verifyGuarantorRelation,
    parseAmount,
    findDate,
    parseLine,
    parseRows,
    sopCheck,
    balanceCheck,
    validateTransactionIntegrity,
    probeBkashTextLayerRows,
    parseBkashFontName,
    checkBkashFonts,
    parseNagadRows,
    signals,
    findHolderName,
    evaluateHolder,
    checkAccountNumber,
    checkPasswordMatch,
    scanBkashKeywords,
    detectProvider,
    analyze,
    prevMonths,
    addDays,
  };
});
