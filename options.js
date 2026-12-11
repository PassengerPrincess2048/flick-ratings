const keyInput = document.getElementById("key");
const saveButton = document.getElementById("save");
const ownPanel = document.getElementById("own-panel");
const status = document.getElementById("status");
const radios = [...document.querySelectorAll('input[name="source"]')];

const show = (text, cls) => {
  status.textContent = text;
  status.className = cls || "";
};

function select(source) {
  for (const r of radios) r.checked = r.value === source;
  ownPanel.hidden = source !== "own";
}

async function clearBackoff() {
  await chrome.storage.local.remove(["rateLimitedUntil", "rateLimitedSource"]);
}

// A saved key means "own key" is the current choice.
chrome.storage.sync.get("omdbKey").then(({ omdbKey }) => {
  if (omdbKey) {
    keyInput.value = omdbKey;
    select("own");
  }
});

// Without the shared service (e.g. a fork that hasn't set API_URL), your
// own key is the only option.
chrome.runtime.sendMessage({ type: "keyStatus" }).then((s) => {
  if (s && !s.hasSharedService) {
    document.getElementById("shared-choice").hidden = true;
    select("own");
    show("This copy isn't connected to the Flick Ratings service, so add your own free key to see ratings.");
  }
});

for (const radio of radios) {
  radio.addEventListener("change", async () => {
    if (!radio.checked) return;
    select(radio.value);
    if (radio.value === "own") {
      show("");
      keyInput.focus();
      return;
    }
    // Back to the shared service: forget the key.
    const { omdbKey } = await chrome.storage.sync.get("omdbKey");
    if (omdbKey) {
      await chrome.storage.sync.remove("omdbKey");
      keyInput.value = "";
      await clearBackoff();
    }
    show("Using the Flick Ratings service.", "ok");
  });
}

saveButton.addEventListener("click", async () => {
  const key = keyInput.value.trim();
  if (!key) return show("Paste your key first.", "err");
  saveButton.disabled = true;
  show("Testing key…");
  try {
    const res = await chrome.runtime.sendMessage({ type: "testKey", key });
    if (!res?.ok) return show(`That key didn't work: ${res?.error || "unknown error"}`, "err");
    await chrome.storage.sync.set({ omdbKey: key });
    await clearBackoff();
    show("Key saved. Reload the page you're watching on to see ratings.", "ok");
  } finally {
    saveButton.disabled = false;
  }
});

keyInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") saveButton.click();
});

document.getElementById("clear").addEventListener("click", async () => {
  const all = await chrome.storage.local.get(null);
  const keys = Object.keys(all).filter((k) => /^r\d*:/.test(k));
  await chrome.storage.local.remove(keys);
  show(`Cleared ${keys.length} cached title${keys.length === 1 ? "" : "s"}.`, "ok");
});
