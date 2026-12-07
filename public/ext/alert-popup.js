const $ = id => document.getElementById(id);
chrome.storage.sync.get({ enabled: false, duration: 30, refresh: 15, watcher: true, notify: true }, s => {
  if (!s.refresh) s.refresh = 15; // old default 0 meant Off, so the list never refreshed
  $("enabled").checked = s.enabled;
  $("watcher").checked = s.watcher;
  $("notify").checked = s.notify;
  $("duration").value = String(s.duration);
  $("refresh").value = String(s.refresh);
});
function save() {
  chrome.storage.sync.set({
    enabled: $("enabled").checked,
    watcher: $("watcher").checked,
    notify: $("notify").checked,
    duration: +$("duration").value,
    refresh: +$("refresh").value
  });
}
["enabled", "watcher", "notify", "duration", "refresh"].forEach(id => $(id).addEventListener("change", save));
$("test").onclick = () => chrome.runtime.sendMessage({ type: "tp-alert-start", seconds: 5 });
$("stop").onclick = () => chrome.runtime.sendMessage({ type: "tp-alert-stop" });

// Upgrade page opens in a normal tab (a popup would close when the folder picker opens).
$("upgrade").addEventListener("click", () => chrome.tabs.create({ url: chrome.runtime.getURL("upgrade.html") }));
