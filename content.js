(() => {
  // Gmail's class names. If Gmail changes its markup, this is the part to update.
  const SEL = {
    row: "tr.zA",
    rowSubject: ".bog",
    rowSnippet: ".y2",
    rowTitle: ".y6",
    body: ".a3s",
    openSubject: "h2.hP",
    unreadRow: "tr.zA.zE",
    selectedRow: "tr.zA.x7",
    checkbox: '[role="checkbox"]',
    listToolbar: '[gh="tm"] .aqJ', // right side, next to the page arrows
  };

  // Tooltip on Gmail's own toolbar button. Matched by name so a wrong guess can't archive or delete.
  const MARK_READ = "mark as read";

  const visible = (el) => el.getClientRects().length > 0;
  const all = (sel) => [...document.querySelectorAll(sel)].filter(visible);
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  async function waitFor(fn, ms = 3000) {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) {
      const result = fn();
      if (result) return result;
    }
    return null;
  }

  const extract = globalThis.gqExtractCode;
  let settings = null; // loaded at the bottom
  const isOn = (key) => settings.enabled && settings[key];
  const seen = new WeakMap(); // element -> { key, code }

  function codeFor(el, key, compute) {
    const hit = seen.get(el);
    if (hit && hit.key === key) return hit.code;
    const code = compute();
    seen.set(el, { key, code });
    return code;
  }

  function makeButton(code, extraClass) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `gq-btn ${extraClass}`;
    b.dataset.code = code;
    b.textContent = `Copy ${code}`;
    b.title = "Copy code to clipboard";
    return b;
  }

  // Add, update or remove the button so it matches `code`.
  function sync(existing, code, insert) {
    if (existing && existing.dataset.code === code) return;
    if (existing) existing.remove();
    if (code) insert();
  }

  function scanRow(row) {
    const title = row.querySelector(SEL.rowTitle);
    if (!title) return;
    const subject = row.querySelector(SEL.rowSubject)?.textContent || "";
    const snippet = (row.querySelector(SEL.rowSnippet)?.textContent || "").replace(/^[\s\u00a0–-]+/, "");
    const code = codeFor(row, `${subject}\n${snippet}`, () =>
      extract(snippet) || extract(`${subject}\n${snippet}`)
    );
    sync(row.querySelector(".gq-btn"), code, () => title.before(makeButton(code, "gq-row")));
  }

  function scanBody(body) {
    if (!visible(body)) return; // collapsed message
    const subject = document.querySelector(SEL.openSubject)?.textContent || "";
    const code = codeFor(body, `${subject}\n${body.textContent}`, () => {
      const text = body.innerText;
      return extract(text) || extract(`${subject}\n${text}`);
    });
    const prev = body.previousElementSibling;
    sync(prev?.classList.contains("gq-btn") ? prev : null, code, () =>
      body.before(makeButton(code, "gq-open"))
    );
  }

  // --- Mark all as read ---

  let marking = false;

  // Gmail's buttons act on mousedown/mouseup, so click() alone does nothing.
  function press(el) {
    const { left, top, width, height } = el.getBoundingClientRect();
    const opts = { bubbles: true, cancelable: true, button: 0, clientX: left + width / 2, clientY: top + height / 2 };
    el.dispatchEvent(new PointerEvent("pointerdown", opts));
    el.dispatchEvent(new MouseEvent("mousedown", opts));
    el.dispatchEvent(new PointerEvent("pointerup", opts));
    el.dispatchEvent(new MouseEvent("mouseup", opts));
    el.dispatchEvent(new MouseEvent("click", opts));
  }

  const isTicked = (row) =>
    row.matches(SEL.selectedRow) || row.querySelector(SEL.checkbox)?.getAttribute("aria-checked") === "true";
  const rowKey = (row) => row.querySelector("[data-thread-id]")?.dataset.threadId || row.id;
  const pressCheckbox = (row) => {
    const box = row.querySelector(SEL.checkbox);
    if (box) press(box);
  };

  // Untick everything except rows the user had ticked. Gmail can rebuild rows after
  // marking them read, so look them up again each time instead of reusing old elements.
  async function untickExcept(keep) {
    for (let i = 0; i < 5; i++) {
      await sleep(300);
      const extra = all(SEL.row).filter((row) => isTicked(row) && !keep.has(rowKey(row)));
      if (!extra.length && i > 0) return;
      extra.forEach(pressCheckbox);
    }
  }

  function findMarkReadButton() {
    return all("[aria-label], [data-tooltip]").find((el) => {
      if (el.closest(SEL.row)) return false; // rows have their own hover button
      const label = el.getAttribute("aria-label") || el.getAttribute("data-tooltip");
      return label.trim().toLowerCase() === MARK_READ;
    });
  }

  // Ticks the unread rows, presses Gmail's "Mark as read", then unticks them.
  async function markAllRead() {
    const rows = all(SEL.unreadRow);
    const keep = new Set(all(SEL.row).filter(isTicked).map(rowKey));
    rows.filter((row) => !isTicked(row)).forEach(pressCheckbox);
    try {
      const button = await waitFor(findMarkReadButton);
      if (!button) return false;
      press(button);
      return !!(await waitFor(() => !rows.some((row) => row.isConnected && row.matches(SEL.unreadRow)), 5000));
    } finally {
      await untickExcept(keep);
    }
  }

  function scanToolbar() {
    if (marking) return;
    const count = isOn("markRead") ? all(SEL.unreadRow).length : 0;
    for (const bar of all(SEL.listToolbar)) {
      let btn = bar.querySelector(".gq-read");
      if (!count) {
        btn?.remove();
        continue;
      }
      if (!btn) {
        btn = document.createElement("button");
        btn.type = "button";
        btn.className = "gq-btn gq-read";
        btn.title = "Mark every unread email on this page as read";
        bar.prepend(btn);
      }
      const label = `Mark ${count} as read`;
      if (btn.textContent !== label) btn.textContent = label;
    }
  }

  async function onMarkRead(btn) {
    if (marking) return;
    marking = true;
    btn.textContent = "Marking…";
    const ok = await markAllRead().catch(() => false);
    if (!ok) {
      btn.textContent = "Couldn't mark as read";
      await sleep(2500);
    }
    marking = false;
    schedule();
  }

  // --- Layout ---

  const EXTRA_ROW_HEIGHT = 8;
  const root = document.documentElement;

  function applyLayout() {
    root.toggleAttribute("data-gq-hide-tabs", isOn("hideTabs"));
    if (!isOn("tallRows")) {
      root.removeAttribute("data-gq-tall");
    } else if (!root.hasAttribute("data-gq-tall")) {
      const rows = all(SEL.row);
      if (!rows.length) return; // tried again on the next scan
      const normal = Math.min(...rows.map((row) => row.getBoundingClientRect().height));
      root.style.setProperty("--gq-row", `${normal + EXTRA_ROW_HEIGHT}px`);
      root.setAttribute("data-gq-tall", getComputedStyle(rows[0]).display.includes("flex") ? "flex" : "table");
    }
  }

  function scan() {
    if (!settings) return;
    applyLayout();
    scanToolbar();
    if (!isOn("copyCodes")) {
      document.querySelectorAll(".gq-row, .gq-open").forEach((btn) => btn.remove());
      return;
    }
    document.querySelectorAll(SEL.row).forEach(scanRow);
    document.querySelectorAll(SEL.body).forEach(scanBody);
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const t = document.createElement("textarea");
      t.value = text;
      t.style.cssText = "position:fixed;opacity:0";
      document.body.append(t);
      t.select();
      const ok = document.execCommand("copy");
      t.remove();
      return ok;
    }
  }

  async function onCopy(btn) {
    const ok = await copy(btn.dataset.code);
    btn.textContent = ok ? "Copied ✓" : "Copy failed";
    btn.classList.toggle("gq-done", ok);
    clearTimeout(btn.gqTimer);
    btn.gqTimer = setTimeout(() => {
      btn.textContent = `Copy ${btn.dataset.code}`;
      btn.classList.remove("gq-done");
    }, 1500);
  }

  // Capture on window so Gmail never sees clicks on our buttons; otherwise copying would open the email.
  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick", "keydown", "keyup"]) {
    window.addEventListener(
      type,
      (e) => {
        const btn = e.target instanceof Element && e.target.closest(".gq-btn");
        if (!btn) return;
        e.stopImmediatePropagation();
        if (type === "click") {
          e.preventDefault();
          if (btn.classList.contains("gq-read")) onMarkRead(btn);
          else onCopy(btn);
        }
      },
      true
    );
  }

  let pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    setTimeout(() => {
      pending = false;
      scan();
    }, 200);
  }
  new MutationObserver(schedule).observe(document, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["class", "style"], // messages expanding and collapsing
  });

  chrome.storage.local.get(globalThis.gqDefaults).then((stored) => {
    settings = stored;
    schedule();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !settings) return;
    for (const key in changes) settings[key] = changes[key].newValue ?? globalThis.gqDefaults[key];
    schedule();
  });
})();
