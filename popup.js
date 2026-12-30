// The individual switches can't be changed while the extension is off, but keep their values.
function lockSettings() {
  const off = !document.getElementById("enabled").checked;
  document.querySelectorAll(".setting input").forEach((box) => (box.disabled = off));
}

chrome.storage.local.get(gqDefaults).then((settings) => {
  for (const key of Object.keys(gqDefaults)) {
    const box = document.getElementById(key);
    box.checked = settings[key];
    box.addEventListener("change", () => {
      chrome.storage.local.set({ [key]: box.checked });
      lockSettings();
    });
  }
  lockSettings();
});

// Remember which drawers were left open.
for (const drawer of document.querySelectorAll("details")) {
  if (localStorage[drawer.id] === "closed") drawer.open = false;
  drawer.addEventListener("toggle", () => {
    localStorage[drawer.id] = drawer.open ? "open" : "closed";
  });
}
