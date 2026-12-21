// TopPay Audit Alert module v3 (merged from toppay-alert).
//  * Beeps when NEW data (Pending Check) or RETURN data (Pending Review) appears on the audit LIST page.
//  * Works while you are inside an audit detail page too: the background keeps a hidden "watcher" list tab
//    and every portal tab gets the banner. Detail pages are never scanned here, so Smart Decision is not slowed.
(() => {
  "use strict";
  if (window.__tpAlertLoaded) return;
  window.__tpAlertLoaded = true;

  const DEFAULTS = { enabled: false, duration: 30, refresh: 15, watcher: true, notify: true }; // refresh: seconds, -1 = Off
  const normSettings = (s) => { const o = Object.assign({}, DEFAULTS, s); if (!o.refresh) o.refresh = 15; return o; }; // old default 0 (=Off) made the list never refresh
  const COUNTS_KEY = "tp_alert_counts";
  const TITLE_PREFIX = "🔔 NEW · ", TITLE_RE = /^🔔 NEW ·\s*/;
  let settings = Object.assign({}, DEFAULTS);
  let isWatcher = false;
  let banner = null, bannerTimer = null;
  let lastCheck = null, lastReview = null, lastRefresh = Date.now();
  let checkQueued = false, baselineDone = false;
  let counts = null; // {check, review, ts} shared between tabs through storage.local
  let chip = null, countsLoaded = false, lastScan = 0;
  const timers = [];
  let observer = null;
  let lastStaleSignature = "";
  const STALE_AFTER_MS = 8 * 60 * 1000;
  const alertTime = window.TPAlertTime || null;

  // After an extension reload/update the old copy of this script is orphaned: stop it quietly.
  const alive = () => { try { return Boolean(chrome.runtime && chrome.runtime.id); } catch (e) { return false; } };
  function cleanup() {
    timers.forEach(clearInterval);
    try { if (observer) observer.disconnect(); } catch (e) { /* ignore */ }
    try { if (banner) banner.remove(); if (chip) chip.remove(); } catch (e) { /* ignore */ }
  }
  const every = (fn, ms) => { timers.push(setInterval(() => { if (!alive()) { cleanup(); return; } fn(); }, ms)); };

  const onList = () => /\/member\/user-audit/i.test(location.pathname) && !/\/detail\//i.test(location.pathname);
  const loadedAt = Date.now();
  const onDetail = () => /\/detail\/[a-zA-Z0-9_-]+/i.test(location.pathname + " " + location.hash);

  function send(msg, cb) {
    try { chrome.runtime.sendMessage(msg, (r) => { void chrome.runtime.lastError; if (cb) cb(r); }); } catch (e) { /* extension reloaded */ }
  }

  function loadSettings() {
    chrome.storage.sync.get(DEFAULTS, (s) => {
      settings = normSettings(s);
      if (!settings.enabled) stopAlarm();
      renderChip();
    });
  }
  function loadCounts() {
    chrome.storage.local.get(COUNTS_KEY, (o) => {
      counts = (o && o[COUNTS_KEY]) || null;
      // Page reloads must not lose the baseline, otherwise "went up" can never be seen after a reload.
      if (counts && lastCheck === null && Date.now() - counts.ts < 30 * 60 * 1000) { lastCheck = counts.check; lastReview = counts.review; }
      countsLoaded = true;
      renderChip();
    });
  }
  loadSettings();
  loadCounts();
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area === "sync") loadSettings();
    if (area === "local" && ch[COUNTS_KEY]) { counts = ch[COUNTS_KEY].newValue || null; renderChip(); }
  });

  function askRole() { send({ type: "tp-alert-whoami" }, (r) => { isWatcher = Boolean(r && r.watcher); }); }
  askRole();
  every(askRole, 5000);

  // ---- visible on-page toggle chip (bottom-left): ON/OFF + live New / Return counts, also on detail pages ----
  function renderChip() {
    if (!document.body) return;
    if (!chip) {
      const old = document.getElementById("tp-alert-chip");
      if (old) old.remove();
      chip = document.createElement("div");
      chip.id = "tp-alert-chip";
      chip.style.cssText =
        "position:fixed;left:16px;bottom:24px;z-index:2147483646;padding:8px 12px;border-radius:10px;" +
        "font:600 12px sans-serif;color:#fff;cursor:pointer;user-select:none;box-shadow:0 4px 14px rgba(0,0,0,.45);" +
        "border:1px solid rgba(255,255,255,.25)";
      chip.onclick = () => chrome.storage.sync.set({ enabled: !settings.enabled });
      document.body.appendChild(chip);
    }
    chip.title = "Click: alert ON/OFF. Beep time, auto-refresh, watcher: toolbar icon" + (lastScan ? "\nLast scan: " + new Date(lastScan).toLocaleTimeString() : "");
    chip.style.background = settings.enabled ? "#16a34a" : "#475569";
    if (!settings.enabled) { chip.textContent = "🔕 Alert OFF"; return; }
    let t = "🔔 Alert ON";
    if (counts && Date.now() - counts.ts < 15 * 60 * 1000) t += " · New " + counts.check + " · Return " + counts.review;
    if (settings.refresh > 0) t += " · ⟳" + settings.refresh + "s";
    if (isWatcher) t += " · watcher";
    chip.textContent = t;
  }
  every(renderChip, 1000);

  // ---- banner (shown in every portal tab when the background broadcasts an alert) ----
  function hideBanner() {
    clearTimeout(bannerTimer);
    if (banner) { banner.remove(); banner = null; }
    if (TITLE_RE.test(document.title)) document.title = document.title.replace(TITLE_RE, "");
  }
  function showBanner(kinds, cnt, seconds) {
    hideBanner();
    const hasNew = kinds.includes("new"), hasRet = kinds.includes("return"), hasStale = kinds.includes("stale");
    const parts = [];
    if (hasStale) parts.push("⏰ Stale Pending data — ৮ মিনিটের বেশি পুরোনো (" + Number(cnt.stale || 0) + ")");
    if (hasNew) parts.push("🆕 New data · Pending Check" + (cnt && cnt.check != null ? " (" + cnt.check + ")" : ""));
    if (hasRet) parts.push("↩ Return data · Pending Review" + (cnt && cnt.review != null ? " (" + cnt.review + ")" : ""));
    if (!parts.length) parts.push("🔔 Alert test");
    const bg = hasStale ? "#7c2d12" : hasNew && hasRet ? "#dc2626" : hasRet ? "#ea580c" : hasNew ? "#2563eb" : "#475569";

    banner = document.createElement("div");
    banner.style.cssText =
      "position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;display:flex;gap:10px;align-items:center;" +
      "background:" + bg + ";color:#fff;padding:10px 14px;border-radius:10px;font:600 14px sans-serif;" +
      "box-shadow:0 4px 18px rgba(0,0,0,.55);border:2px solid rgba(255,255,255,.5)";
    const label = document.createElement("span");
    label.textContent = parts.join("   |   ");
    label.style.cursor = "pointer";
    label.title = "Click to stop the beep";
    label.onclick = stopAlarm;
    banner.appendChild(label);
    const mkBtn = (txt, fn) => {
      const b = document.createElement("button");
      b.textContent = txt;
      b.style.cssText = "cursor:pointer;border:0;border-radius:6px;padding:4px 10px;font:700 12px sans-serif;background:rgba(255,255,255,.92);color:#111";
      b.onclick = (e) => { e.stopPropagation(); fn(); };
      return b;
    };
    if (onDetail() || isWatcher) banner.appendChild(mkBtn("📋 Go to list", () => { send({ type: "tp-alert-open-list" }); stopAlarm(); }));
    banner.appendChild(mkBtn("✖ Stop", stopAlarm));
    document.body.appendChild(banner);
    if (!TITLE_RE.test(document.title)) document.title = TITLE_PREFIX + document.title;
    // A stale alert is persistent until the reviewer explicitly presses Stop.
    if (!hasStale) bannerTimer = setTimeout(hideBanner, (seconds || settings.duration || 30) * 1000);
  }
  function stopAlarm() { hideBanner(); send({ type: "tp-alert-stop" }); }

  // ---- list page scanning ----
  function readCounts() {
    const out = { check: 0, review: 0, found: false };
    document.querySelectorAll("label.el-radio-button").forEach((l) => {
      const t = l.textContent.replace(/\s+/g, " ").trim();
      const m = t.match(/^(Pending Check|Pending Review)\s*\((\d+)\)/);
      if (m) {
        out.found = true;
        out[m[1] === "Pending Check" ? "check" : "review"] = parseInt(m[2], 10);
      } else if (/^Pending (Check|Review)/.test(t)) out.found = true;
    });
    return out;
  }

  // Which tab is active? "check" / "review" / "other" / null (unknown -> trust counts only)
  function activeTab() {
    const act = document.querySelector("label.el-radio-button.is-active");
    if (!act) return null;
    const t = act.textContent.replace(/\s+/g, " ").trim();
    if (/^Pending Check/.test(t)) return "check";
    if (/^Pending Review/.test(t)) return "review";
    return "other";
  }

  // Stable key per case card: ID + masked phone
  function readCardKeys() {
    const keys = new Set();
    document.querySelectorAll(".audit-card").forEach((c) => {
      const txt = c.textContent;
      const id = txt.match(/ID:\s*(\d+)/);
      const ph = txt.match(/\d{3}\*{4}\d{4}|\b\d{11}\b/);
      if (id || ph) keys.add((id ? id[1] : "") + "|" + (ph ? ph[0] : ""));
    });
    return keys;
  }

  function readStaleCaseKeys() {
    const stale = new Set();
    // Only pending queues qualify. Do not age cards from Approved/All/other tabs.
    const tab = activeTab();
    if (tab !== "check" && tab !== "review") return stale;
    if (!alertTime || typeof alertTime.cardTimestamp !== "function") return stale;
    const now = Date.now();
    document.querySelectorAll(".audit-card").forEach((card) => {
      const txt = card.textContent || "";
      const id = txt.match(/ID:\s*(\d+)/);
      const ph = txt.match(/\d{3}\*{4}\d{4}|\b\d{11}\b/);
      if (!id && !ph) return;
      const ts = alertTime.cardTimestamp(card);
      // Never substitute first-seen time: an unreadable portal timestamp is not evidence of age.
      if (ts == null || typeof alertTime.isStaleTimestamp !== "function") return;
      if (alertTime.isStaleTimestamp(ts, now, STALE_AFTER_MS, 90 * 24 * 3600 * 1000)) {
        stale.add((id ? id[1] : "") + "|" + (ph ? ph[0] : ""));
      }
    });
    return stale;
  }

  // Seen cases are remembered (12h) so a page reload does not re-beep for the same cases.
  const SEEN_KEY = "tp_alert_seen", SEEN_TTL = 12 * 3600 * 1000;
  let seen = null; // {key: ts}, null until loaded
  chrome.storage.local.get(SEEN_KEY, (o) => { seen = (o && o[SEEN_KEY]) || {}; });
  function saveSeen() {
    const now = Date.now();
    Object.keys(seen).forEach((k) => { if (now - seen[k] > SEEN_TTL) delete seen[k]; });
    const ks = Object.keys(seen);
    if (ks.length > 500) ks.sort((x, y) => seen[x] - seen[y]).slice(0, ks.length - 500).forEach((k) => delete seen[k]);
    chrome.storage.local.set({ [SEEN_KEY]: seen });
  }

  function publishCounts(c) {
    if (!c.found) return;
    const now = Date.now();
    if (!counts || counts.check !== c.check || counts.review !== c.review || now - counts.ts > 60000) {
      counts = { check: c.check, review: c.review, ts: now };
      try { chrome.storage.local.set({ [COUNTS_KEY]: counts }); } catch (e) { /* ignore */ }
    }
  }

  // Auto refresh = FULL page reload of the audit list. The portal only updates the "Pending Check (n)" /
  // "Pending Review (n)" counts on a full reload (a Search click refreshes only the rows), so the counts - and
  // therefore the New / Return alert - stayed stale. Detail pages and all other pages are never reloaded.
  function refreshEvery() {
    const r = settings.refresh;
    if (r === -1) return isWatcher ? 15 : 0;   // Off for your own tab; the hidden watcher still has to poll
    return r > 0 ? r : 15;
  }
  // Do not yank a page the human is working on (typing in a filter, a dialog open, an alert still showing).
  function userBusy() {
    if (banner) return true;
    const ae = document.activeElement;
    if (ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName) && ae.value) return true;
    const dlg = [...document.querySelectorAll(".el-dialog__wrapper, .el-message-box__wrapper")].some((e) => e.offsetParent !== null || getComputedStyle(e).display !== "none");
    return dlg;
  }
  function maybeRefresh() {
    const sec = refreshEvery();
    if (!settings.enabled || !sec || !onList()) return;
    const now = Date.now();
    if (now - lastRefresh < sec * 1000 - 1500) return;
    if (!isWatcher && userBusy()) return;     // try again on the next tick
    lastRefresh = now;
    location.reload();
  }

  // After a reload the counts first render as 0 for a moment. Only trust them once the page has settled.
  let rawKey = "", rawSince = 0;
  function settled(c) {
    const now = Date.now();
    if (now - loadedAt < 3500) return false;
    if (document.querySelector(".el-loading-mask")) { rawKey = ""; return false; }
    const key = c.check + "/" + c.review;
    if (key !== rawKey) { rawKey = key; rawSince = now; return false; }
    if (now - rawSince < 2000) return false;
    // 0/0 straight after a reload while we remember something bigger = data not loaded yet, wait a bit longer
    if (c.check === 0 && c.review === 0 && counts && (counts.check > 0 || counts.review > 0) && now - loadedAt < 9000) return false;
    return true;
  }

  function check() {
    if (!settings.enabled || !onList() || seen === null || !countsLoaded) return;
    const c = readCounts();
    const tab = activeTab();
    const kinds = new Set();
    if (tab === "check" || tab === "review") {
      const stale = [...readStaleCaseKeys()].sort();
      const sig = stale.join(";");
      if (sig !== lastStaleSignature) {
        lastStaleSignature = sig;
        send({ type: "tp-alert-stale-state", staleKeys: stale, count: stale.length });
      }
    }

    // 1) A card we have not seen before, only while a Pending tab is showing (never on Approved/All...)
    if (tab === "check" || tab === "review" || (tab === null && !c.found)) {
      const keys = readCardKeys();
      if (keys.size) {
        const silent = !baselineDone && Object.keys(seen).length === 0; // very first scan: just learn what is there
        baselineDone = true;
        const now = Date.now(); let changed = false;
        keys.forEach((k) => {
          if (!seen[k]) { changed = true; if (!silent) kinds.add(tab === "review" ? "return" : "new"); }
          seen[k] = now;
        });
        if (changed) saveSeen();
      }
    }
    // 2) Count tabs: Pending Check went up = NEW data, Pending Review went up = RETURN data
    if (c.found && settled(c)) {
      lastScan = Date.now();
      if (lastCheck !== null && c.check > lastCheck) kinds.add("new");
      if (lastReview !== null && c.review > lastReview) kinds.add("return");
      lastCheck = c.check; lastReview = c.review;
      publishCounts(c);
    }
    if (kinds.size) {
      send({ type: "tp-alert-found", kinds: [...kinds], counts: { check: c.found ? c.check : null, review: c.found ? c.review : null } });
    }
  }

  every(() => { maybeRefresh(); check(); }, 1000);
  // DOM change -> check soon, but debounced so heavy detail pages are not slowed down
  observer = new MutationObserver(() => {
    if (checkQueued || !onList() || !alive()) return;
    checkQueued = true;
    setTimeout(() => { checkQueued = false; check(); }, 300);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || !alive()) return;
    if (msg.type === "tp-alert-tick") { maybeRefresh(); check(); }
    else if (msg.type === "tp-alert-show") showBanner(Array.isArray(msg.kinds) ? msg.kinds : [], msg.counts || {}, msg.seconds);
    else if (msg.type === "tp-alert-hide") hideBanner();
  });
})();
