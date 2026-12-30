// Keeps the toolbar icon in step with the on/off switch. Chrome forgets a changed icon
// when it restarts, so it's also set each time this worker starts.
importScripts("settings.js");

async function updateIcon() {
  const { enabled } = await chrome.storage.local.get(gqDefaults);
  const suffix = enabled ? "" : "-off";
  const path = {};
  for (const size of [16, 32, 48, 128]) path[size] = `/icons/icon${size}${suffix}.png`;
  await chrome.action.setIcon({ path });
  await chrome.action.setTitle({ title: enabled ? "Gmail Tweaks" : "Gmail Tweaks (off)" });
}

chrome.runtime.onStartup.addListener(updateIcon);
chrome.runtime.onInstalled.addListener(updateIcon);
chrome.storage.onChanged.addListener((changes) => {
  if (changes.enabled) updateIcon();
});
updateIcon();
