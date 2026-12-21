// TopPay Audit Alert v3 - service-worker part (loaded via importScripts from background.js).
//  * plays the beep (offscreen doc), fans the alert out to EVERY portal tab (so it also shows while you
//    are inside an audit detail page), shows a desktop notification,
//  * keeps a small pinned "watcher" tab on the audit LIST while you work on a detail page, so new
//    (Pending Check) and return (Pending Review) data is still noticed.
(function () {
  const PORTAL = ["https://web.toppaybd.com/*", "http://web.toppaybd.com/*"];
  const LIST_URL = "https://web.toppaybd.com/member/user-audit";
  const DEFAULTS = { enabled: false, duration: 30, refresh: 15, watcher: true, notify: true };
  const isDetail = (u) => /\/detail\/[A-Za-z0-9_-]+/i.test(u || "");
  const isList = (u) => /\/member\/user-audit/i.test(u || "") && !isDetail(u);

  const syncGet = () => new Promise((r) => chrome.storage.sync.get(DEFAULTS, r));
  const sessGet = (k) => new Promise((r) => { try { chrome.storage.session.get(k, (o) => r(o || {})); } catch (e) { r({}); } });
  const sessSet = (o) => new Promise((r) => { try { chrome.storage.session.set(o, () => r()); } catch (e) { r(); } });
  const portalTabs = () => new Promise((r) => chrome.tabs.query({ url: PORTAL }, (t) => { void chrome.runtime.lastError; r(t || []); }));
  const getTab = (id) => new Promise((r) => chrome.tabs.get(id, (t) => { void chrome.runtime.lastError; r(t || null); }));

  async function ensureOffscreen() {
    const ctxs = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
    if (ctxs.length) return;
    await chrome.offscreen.createDocument({
      url: "alert-offscreen.html",
      reasons: ["AUDIO_PLAYBACK"],
      justification: "Play alert beep when new audit data arrives"
    });
  }

  function startBeep(kind, seconds) {
    ensureOffscreen()
      .then(() => chrome.runtime.sendMessage({ target: "offscreen", type: "start", kind, seconds }))
      .catch(() => {});
  }

  async function broadcast(msg) {
    (await portalTabs()).forEach((t) => chrome.tabs.sendMessage(t.id, msg).catch(() => {}));
  }

  function notify(kinds, c) {
    const hasNew = kinds.includes("new"), hasRet = kinds.includes("return");
    const title = hasNew && hasRet ? "TopPay: New + Return data"
      : hasRet ? "TopPay: Return data (Pending Review)" : "TopPay: New data (Pending Check)";
    const message = "Pending Check: " + (c.check != null ? c.check : "-") + "   |   Pending Review: " + (c.review != null ? c.review : "-");
    try {
      chrome.notifications.clear("tp-alert", () => {
        void chrome.runtime.lastError;
        chrome.notifications.create("tp-alert",
          { type: "basic", iconUrl: "icons/icon128.png", title, message, priority: 2, requireInteraction: true },
          () => { void chrome.runtime.lastError; });
      });
    } catch (e) { /* notifications permission missing */ }
  }

  async function stopAll() {
    chrome.runtime.sendMessage({ target: "offscreen", type: "stop" }).catch(() => {});
    broadcast({ type: "tp-alert-hide" });
    try {
      chrome.notifications.clear("tp-alert", () => { void chrome.runtime.lastError; });
      chrome.notifications.clear("tp-alert-stale", () => { void chrome.runtime.lastError; });
    } catch (e) { /* ignore */ }
  }

  async function manualStop() {
    const state = await sessGet(["tpStaleActive", "tpStaleMuted"]);
    if (state.tpStaleActive) await sessSet({ tpStaleMuted: true });
    await stopAll();
  }

  async function onStaleState(msg) {
    const s = await syncGet();
    const keys = [...new Set((Array.isArray(msg.staleKeys) ? msg.staleKeys : []).filter((x) => typeof x === "string" && x.length < 120))].sort();
    const active = keys.length > 0;
    const prev = await sessGet(["tpStaleKeys", "tpStaleActive", "tpStaleMuted"]);
    if (!active) {
      if (prev.tpStaleActive) await stopAll();
      await sessSet({ tpStaleKeys: [], tpStaleActive: false, tpStaleMuted: false });
      return;
    }
    const hadNewStaleCase = keys.some((key) => !(prev.tpStaleKeys || []).includes(key));
    const muted = Boolean(prev.tpStaleMuted && !hadNewStaleCase);
    await sessSet({ tpStaleKeys: keys, tpStaleActive: true, tpStaleMuted: muted });
    if (!s.enabled || muted) return;
    if (!prev.tpStaleActive || (hadNewStaleCase && prev.tpStaleMuted)) {
      startBeep("stale", 0);
      if (s.notify) {
        try {
          chrome.notifications.create("tp-alert-stale", { type: "basic", iconUrl: "icons/icon128.png",
            title: "TopPay: Stale Pending cases", message: keys.length + " case(s) are older than 8 minutes. Stop the alarm after review.",
            priority: 2, requireInteraction: true }, () => { void chrome.runtime.lastError; });
        } catch (e) { /* notifications are optional */ }
      }
    }
    // Re-broadcast even if the same keys remain: a refreshed/new portal tab needs the persistent banner.
    broadcast({ type: "tp-alert-show", kinds: ["stale"], counts: { stale: keys.length }, seconds: 0 });
  }

  async function onFound(msg) {
    const kinds = (Array.isArray(msg.kinds) ? msg.kinds : []).filter((k) => k === "new" || k === "return");
    if (!kinds.length) return;
    const s = await syncGet();
    if (!s.enabled) return;
    const counts = msg.counts || {};
    const sig = kinds.slice().sort().join("+") + ":" + JSON.stringify(counts);
    const { tpLast } = await sessGet("tpLast");
    const now = Date.now();
    if (tpLast && tpLast.sig === sig && now - tpLast.ts < 6000) return; // same alert from two scanners
    await sessSet({ tpLast: { sig, ts: now } });
    const staleState = await sessGet(["tpStaleActive", "tpStaleMuted"]);
    const staleAlarmActive = Boolean(staleState.tpStaleActive && !staleState.tpStaleMuted);
    const beepKind = kinds.includes("new") && kinds.includes("return") ? "both" : kinds.includes("return") ? "return" : "new";
    // A new/return event must never replace the persistent 8-minute stale alarm.
    if (!staleAlarmActive) startBeep(beepKind, s.duration);
    broadcast({ type: "tp-alert-show", kinds: staleAlarmActive ? [...kinds, "stale"] : kinds, counts,
      seconds: staleAlarmActive ? 0 : s.duration });
    if (s.notify) notify(kinds, counts);
  }

  // Bring the list tab to the front (the watcher becomes a normal tab you can work in).
  async function openList() {
    const tabs = await portalTabs();
    const { tpWatcherId } = await sessGet("tpWatcherId");
    const target = tabs.find((t) => t.id === tpWatcherId && isList(t.url)) || tabs.find((t) => isList(t.url));
    if (target) {
      if (target.id === tpWatcherId) await sessSet({ tpWatcherId: null });
      chrome.tabs.update(target.id, { active: true, pinned: false }, () => { void chrome.runtime.lastError; });
      chrome.windows.update(target.windowId, { focused: true }, () => { void chrome.runtime.lastError; });
    } else {
      chrome.tabs.create({ url: LIST_URL });
    }
  }
  try {
    chrome.notifications.onClicked.addListener((id) => {
      if (id === "tp-alert" || id === "tp-alert-stale") { openList(); chrome.notifications.clear(id, () => { void chrome.runtime.lastError; }); manualStop(); }
    });
  } catch (e) { /* ignore */ }

  // ---- watcher tab: only exists while alert is ON, a detail page is open and no normal list tab is open ----
  let managing = false, manageTimer = null;
  async function manageWatcher() {
    if (managing) return;
    managing = true;
    try {
      const s = await syncGet();
      const tabs = await portalTabs();
      let { tpWatcherId } = await sessGet("tpWatcherId");
      let watcher = tpWatcherId ? await getTab(tpWatcherId) : null;
      if (watcher) {
        const u = watcher.url || watcher.pendingUrl || "";
        if (u && !isList(u)) watcher = null; // user navigated it elsewhere -> it is a normal tab now
      }
      if (tpWatcherId && !watcher) { tpWatcherId = null; await sessSet({ tpWatcherId: null }); }
      const userLists = tabs.filter((t) => isList(t.url) && (!watcher || t.id !== watcher.id));
      const detailTab = tabs.find((t) => isDetail(t.url));
      const want = Boolean(s.enabled && s.watcher && detailTab && userLists.length === 0);
      if (want && !watcher) {
        const t = await new Promise((res) => chrome.tabs.create(
          { url: LIST_URL, active: false, pinned: true, windowId: detailTab.windowId },
          (x) => { void chrome.runtime.lastError; res(x || null); }));
        if (t) await sessSet({ tpWatcherId: t.id });
      } else if (!want && watcher) {
        chrome.tabs.remove(watcher.id, () => { void chrome.runtime.lastError; });
        await sessSet({ tpWatcherId: null });
      }
    } finally { managing = false; }
  }
  function manageSoon() { clearTimeout(manageTimer); manageTimer = setTimeout(manageWatcher, 600); }

  chrome.tabs.onUpdated.addListener((_id, ch) => { if (ch.url || ch.status === "complete") manageSoon(); });
  chrome.tabs.onRemoved.addListener(manageSoon);
  chrome.storage.onChanged.addListener((_c, area) => {
    if (area !== "sync") return;
    manageSoon();
    // Turning alerts back ON while stale cases remain must restore the persistent alarm.
    if (_c.enabled && _c.enabled.newValue === true) {
      sessGet(["tpStaleActive", "tpStaleMuted", "tpStaleKeys"]).then(async (state) => {
        if (!state.tpStaleActive || !(state.tpStaleKeys || []).length) return;
        await sessSet({ tpStaleMuted: false });
        startBeep("stale", 0);
        const keys = state.tpStaleKeys || [];
        broadcast({ type: "tp-alert-show", kinds: ["stale"], counts: { stale: keys.length }, seconds: 0 });
      });
    }
  });

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || msg.target === "offscreen" || typeof msg.type !== "string" || msg.type.indexOf("tp-alert") !== 0) return;
    if (msg.type === "tp-alert-start") {               // "Test sound" button
      const secs = msg.seconds || 5;
      startBeep("new", secs);
      broadcast({ type: "tp-alert-show", kinds: ["test"], counts: {}, seconds: secs });
    } else if (msg.type === "tp-alert-stop") {
      manualStop();
    } else if (msg.type === "tp-alert-stale-state") {
      onStaleState(msg);
    } else if (msg.type === "tp-alert-found") {
      onFound(msg);
    } else if (msg.type === "tp-alert-open-list") {
      openList();
    } else if (msg.type === "tp-alert-need-watcher") {
      manageSoon();
    } else if (msg.type === "tp-alert-whoami") {
      sessGet("tpWatcherId").then((o) => sendResponse({ watcher: Boolean(sender.tab && o.tpWatcherId === sender.tab.id) }));
      return true;
    }
  });

  // Keep background tabs ticking (Chrome throttles timers in hidden tabs)
  function tick() {
    chrome.runtime.getPlatformInfo(() => {});
    chrome.tabs.query({ url: PORTAL }, (tabs) => {
      void chrome.runtime.lastError;
      (tabs || []).forEach((t) => chrome.tabs.sendMessage(t.id, { type: "tp-alert-tick" }).catch(() => {}));
    });
    manageWatcher();
  }
  setInterval(tick, 10000);

  function setupAlarm() {
    chrome.alarms.get("tp-alert-wake", (a) => {
      if (!a) chrome.alarms.create("tp-alert-wake", { periodInMinutes: 0.5 });
    });
  }
  // Open portal tabs keep an orphaned (dead) copy of the old script after an extension reload/update, which is why
  // the alert only worked after pressing F5. Re-inject the alert module so no manual refresh is needed any more.
  async function reinject() {
    try {
      (await portalTabs()).forEach((t) => {
        // Existing tabs need the timestamp helper as well as alert.js after an extension update.
        chrome.scripting.executeScript({ target: { tabId: t.id }, files: ["lib/alert-time.js", "alert.js"] }).catch(() => {});
      });
    } catch (e) { /* ignore */ }
  }
  chrome.runtime.onInstalled.addListener((d) => { if (d && (d.reason === "update" || d.reason === "install")) reinject(); });
  chrome.runtime.onInstalled.addListener(setupAlarm);
  chrome.runtime.onStartup.addListener(setupAlarm);
  setupAlarm();
  chrome.alarms.onAlarm.addListener((a) => { if (a.name === "tp-alert-wake") tick(); });
})();
