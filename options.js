const keyInput = document.getElementById("key");
const status = document.getElementById("status");

const show = (text, cls) => {
  status.textContent = text;
  status.className = cls || "";
};

chrome.storage.sync.get("omdbKey").then(({ omdbKey }) => {
  if (omdbKey) keyInput.value = omdbKey;
});

// Without a bundled key (e.g. built from source without config.js), your
// own key is required.
chrome.runtime.sendMessage({ type: "keyStatus" }).then((s) => {
  if (s && !s.hasBundledKey) {
    document.getElementById("intro").textContent =
      "Ratings come from OMDb. This copy of Flick Ratings has no shared key, so add your own free key to see ratings.";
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
  await chrome.storage.local.remove(["rateLimitedUntil", "rateLimitedKey"]);
  show("Saved. Reload the page you're watching on to see ratings.", "ok");
});

document.getElementById("remove").addEventListener("click", async () => {
  await chrome.storage.sync.remove("omdbKey");
  keyInput.value = "";
  show("Using the shared key.", "ok");
});

document.getElementById("clear").addEventListener("click", async () => {
  const all = await chrome.storage.local.get(null);
  const keys = Object.keys(all).filter((k) => /^r\d*:/.test(k));
  await chrome.storage.local.remove(keys);
  show(`Cleared ${keys.length} cached title${keys.length === 1 ? "" : "s"}.`, "ok");
});
