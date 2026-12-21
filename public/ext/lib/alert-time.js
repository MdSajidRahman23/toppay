/* Pure helpers for portal-created timestamps used by the 8-minute stale-case alert. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.TPAlertTime = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const MONTHS = { jan:0, january:0, feb:1, february:1, mar:2, march:2, apr:3, april:3, may:4,
    jun:5, june:5, jul:6, july:6, aug:7, august:7, sep:8, sept:8, september:8,
    oct:9, october:9, nov:10, november:10, dec:11, december:11 };

  function validDate(y, m, d, hh, mm, ss) {
    if (![y,m,d,hh,mm,ss].every(Number.isFinite) || y < 2000 || y > 2100 || m < 0 || m > 11 || d < 1 || d > 31 || hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) return null;
    const dt = new Date(y, m, d, hh, mm, ss, 0);
    if (dt.getFullYear() !== y || dt.getMonth() !== m || dt.getDate() !== d) return null;
    return dt.getTime();
  }
  function parsePortalTimestamp(value) {
    if (value == null) return null;
    const toAsciiDigits = (x) => String(x).replace(/[\u09E6-\u09EF\u0660-\u0669]/g, (ch) => {
      const cp = ch.charCodeAt(0);
      return String(cp >= 0x09E6 && cp <= 0x09EF ? cp - 0x09E6 : cp - 0x0660);
    });
    const s = toAsciiDigits(value).trim();
    if (!s) return null;
    if (/^\d{10,13}$/.test(s)) {
      const n = Number(s);
      const ms = s.length <= 10 ? n * 1000 : n;
      return Number.isFinite(ms) && ms > 946684800000 && ms < 4133980800000 ? ms : null;
    }
    // Explicit ISO-like date/time; date-only values are intentionally rejected.
    let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[T ](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(Z|[+-]\d{2}:?\d{2})?$/i.exec(s);
    if (m) {
      const y = +m[1], month = +m[2] - 1, day = +m[3];
      const hour = +m[4], minute = +m[5], second = +(m[6] || 0);
      // No explicit zone means the portal's displayed local time. Keep local parsing here.
      if (!m[7]) return validDate(y, month, day, hour, minute, second);

      // With Z or +/-HH:MM, parse the wall-clock components as UTC first, then
      // apply the declared offset exactly once. Using validDate() here would
      // apply the machine's local timezone and then subtract the explicit
      // offset again (a six-hour error on Asia/Dhaka workstations).
      if (![y, month, day, hour, minute, second].every(Number.isFinite) ||
          y < 2000 || y > 2100 || month < 0 || month > 11 || day < 1 || day > 31 ||
          hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) return null;
      const utcBase = Date.UTC(y, month, day, hour, minute, second);
      const check = new Date(utcBase);
      if (check.getUTCFullYear() !== y || check.getUTCMonth() !== month ||
          check.getUTCDate() !== day || check.getUTCHours() !== hour ||
          check.getUTCMinutes() !== minute || check.getUTCSeconds() !== second) return null;
      if (m[7].toUpperCase() === "Z") return utcBase;
      const off = /([+-])(\d{2}):?(\d{2})/.exec(m[7]);
      if (!off) return null;
      const offHours = Number(off[2]), offMinutes = Number(off[3]);
      if (offHours > 23 || offMinutes > 59) return null;
      const offsetMinutes = (offHours * 60 + offMinutes) * (off[1] === "+" ? 1 : -1);
      const result = utcBase - offsetMinutes * 60000;
      return result > 946684800000 && result < 4133980800000 ? result : null;
    }
    // dd/mm/yyyy or dd-mm-yyyy with an explicit time.
    m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i.exec(s);
    if (m) {
      let hh = +m[4]; const ap = (m[7] || "").toUpperCase();
      if (ap === "PM" && hh < 12) hh += 12;
      if (ap === "AM" && hh === 12) hh = 0;
      return validDate(+m[3], +m[2]-1, +m[1], hh, +m[5], +(m[6] || 0));
    }
    // dd-MMM-yyyy with explicit time, common in admin portals.
    m = /^(\d{1,2})[- ]([A-Za-z]{3,9})[- ,]+(\d{4})[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i.exec(s);
    if (m && Object.prototype.hasOwnProperty.call(MONTHS, m[2].toLowerCase())) {
      let hh = +m[4]; const ap = (m[7] || "").toUpperCase();
      if (ap === "PM" && hh < 12) hh += 12;
      if (ap === "AM" && hh === 12) hh = 0;
      return validDate(+m[3], MONTHS[m[2].toLowerCase()], +m[1], hh, +m[5], +(m[6] || 0));
    }
    // Month-name-first formats such as "Dec 21, 2026 1:30 PM".
    m = /^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i.exec(s);
    if (m && Object.prototype.hasOwnProperty.call(MONTHS, m[1].toLowerCase())) {
      let hh = +m[4]; const ap = (m[7] || "").toUpperCase();
      if (ap === "PM" && hh < 12) hh += 12;
      if (ap === "AM" && hh === 12) hh = 0;
      return validDate(+m[3], MONTHS[m[1].toLowerCase()], +m[2], hh, +m[5], +(m[6] || 0));
    }
    // Let Date parse only strings that include both date and time markers.
    if (/\d{4}/.test(s) && /\d{1,2}:\d{2}/.test(s)) {
      const t = Date.parse(s);
      if (Number.isFinite(t) && t > 946684800000 && t < 4133980800000) return t;
    }
    return null;
  }
  function isStaleTimestamp(timestamp, now, thresholdMs, maxAgeMs) {
    const ts = Number(timestamp), current = Number(now), threshold = Number(thresholdMs), maxAge = Number(maxAgeMs);
    if (![ts, current, threshold, maxAge].every(Number.isFinite)) return false;
    const age = current - ts;
    return age >= threshold && age <= maxAge;
  }
  function cardTimestamp(card) {
    if (!card || typeof card.querySelectorAll !== "function") return null;
    const attrs = ["data-created-at", "data-created", "data-submitted-at", "data-submit-time", "data-application-time", "data-timestamp", "datetime"];
    for (const node of [card, ...Array.from(card.querySelectorAll("time,[data-created-at],[data-created],[data-submitted-at],[data-submit-time],[data-application-time],[data-timestamp],[class*=created],[class*=submit]"))]) {
      for (const a of attrs) {
        const value = node.getAttribute && node.getAttribute(a);
        const parsed = parsePortalTimestamp(value);
        if (parsed != null) return parsed;
      }
      const text = (node.textContent || "").replace(/\s+/g, " ").trim();
      const parsed = parsePortalTimestamp(text);
      if (parsed != null) return parsed;
    }
    const txt = (card.textContent || "").replace(/\s+/g, " ").trim();
    const patterns = [
      /(?:created|submitted|application\s*(?:date|time)|তারিখ|জমা)[^\d]{0,24}(\d{4}[-/]\d{1,2}[-/]\d{1,2}[ T]+\d{1,2}:\d{2}(?::\d{2})?)/i,
      /(?:created|submitted|application\s*(?:date|time)|তারিখ|জমা)[^\d]{0,24}(\d{1,2}[/-]\d{1,2}[/-]\d{4}[ ,T]+\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?)/i,
      /(?:created|submitted|application\s*(?:date|time)|তারিখ|জমা)[^\d]{0,24}(\d{1,2}[- ][A-Za-z]{3,9}[- ,]+\d{4}[ ,T]+\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?)/i,
    ];
    for (const re of patterns) { const m = re.exec(txt); if (m) { const t = parsePortalTimestamp(m[1]); if (t != null) return t; } }
    return null;
  }
  return { parsePortalTimestamp, cardTimestamp, isStaleTimestamp };
});
