const keyInput = document.getElementById("key");
const status = document.getElementById("status");

const show = (text, cls) => {
  status.textContent = text;
  status.className = cls || "";
};

chrome.storage.sync.get("omdbKey").then(({ omdbKey }) => {
  if (omdbKey) keyInput.value = omdbKey;
});

// Without the shared service (e.g. a fork that hasn't set API_URL), your
// own key is required.
chrome.runtime.sendMessage({ type: "keyStatus" }).then((s) => {
  if (s && !s.hasSharedService) {
    document.getElementById("intro").textContent =
      "Ratings come from OMDb. This copy of Flick Ratings isn't connected to the shared ratings service, so add your own free key to see ratings.";
    document.getElementById("remove").hidden = true;
  }
});

document.getElementById("save").addEventListener("click", async () => {
  const key = keyInput.value.trim();
  if (!key) return show("Paste a key first.", "err");
  show("Testing key…");
  const res = await chrome.runtime.sendMessage({ type: "testKey", key });
  if (!res?.ok) return show(`Key didn't work: ${res?.error || "unknown error"}`, "err");
  await chrome.storage.sync.set({ omdbKey: key });
  await chrome.storage.local.remove(["rateLimitedUntil", "rateLimitedSource"]);
  show("Saved. Reload the page you're watching on to see ratings.", "ok");
});

document.getElementById("remove").addEventListener("click", async () => {
  await chrome.storage.sync.remove("omdbKey");
  keyInput.value = "";
  await chrome.storage.local.remove(["rateLimitedUntil", "rateLimitedSource"]);
  show("Using the shared ratings service.", "ok");
});

document.getElementById("clear").addEventListener("click", async () => {
  const all = await chrome.storage.local.get(null);
  const keys = Object.keys(all).filter((k) => /^r\d*:/.test(k));
  await chrome.storage.local.remove(keys);
  show(`Cleared ${keys.length} cached title${keys.length === 1 ? "" : "s"}.`, "ok");
});
