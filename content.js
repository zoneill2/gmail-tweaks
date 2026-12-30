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
    tab: '.aKh [role="tab"]',
    inboxLink: 'a[href$="#inbox"]', // in the sidebar
    checkbox: '[role="checkbox"]',
    rowDate: "td.xW [title]", // the tooltip has the full date: "Wed, Dec 30, 2026, 1:23 PM"
    listToolbar: '[gh="tm"] .aqJ', // right side, next to the page arrows
    pageRange: ".Dj", // "1–50 of 900"
    saveSettings: '[guidedhelpid="save_changes_button"]',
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

  // --- Page controls ---

  const PAGE_SIZES = [25, 50, 100];
  const GMAIL_SIZES = "10,15,20,25,50,100"; // identifies the right dropdown in any language
  let pageSize = 0; // 0 = not known yet
  let inboxTotal = 0;
  let resizing = false; // the page size is being changed
  let jumping = false; // on the way to another page

  // Gmail puts the page in the address (#label/Work/p3, #search/foo/p2), except in the
  // inbox, where it ignores page numbers. Searches for the same mail do accept them, so
  // that's how we jump around the inbox.
  const INBOX_SEARCH = "#search/in%3Ainbox";
  const PRIMARY_SEARCH = "#search/in%3Ainbox+category%3Aprimary";

  // With the reading pane on, the open email's id comes at the end of the address.
  function readAddress() {
    const parts = (location.hash.slice(1) || "inbox").split("/");
    const named = ["label", "search", "category"].includes(parts[0]) ? 2 : 1;
    if (parts.length > named && /^(?:[A-Za-z]{24,}|[0-9a-f]{16})$/.test(parts.at(-1))) parts.pop();
    const page = parts.length > named && /^p(\d+)$/.exec(parts.at(-1));
    if (page) parts.pop();
    const base = `#${parts.join("/")}`;
    return { base, page: page ? +page[1] : 1, isInbox: ["#inbox", INBOX_SEARCH, PRIMARY_SEARCH].includes(base) };
  }

  const currentFrom = () => all(SEL.listToolbar).map(readRange).find(Boolean)?.from;

  async function goToPage(page) {
    if (jumping) return;
    jumping = true;
    const start = location.hash || "#inbox";
    const { base, isInbox } = readAddress();
    const from = (page - 1) * pageSize + 1;
    const arrived = () => currentFrom() === from;
    try {
      // The sidebar link is the only way back to the top of the real inbox.
      const inboxLink = page === 1 && isInbox && all(SEL.inboxLink)[0];
      if (inboxLink) {
        press(inboxLink);
        if (await waitFor(arrived)) return;
      }
      let target = base;
      if (base === "#inbox") target = document.querySelectorAll(SEL.tab).length > 1 ? PRIMARY_SEARCH : INBOX_SEARCH;
      location.hash = page > 1 ? `${target}/p${page}` : target;
      if (await waitFor(arrived, 8000)) return;
      location.hash = start;
      alert(`Gmail Tweaks couldn't open page ${page}.`);
    } finally {
      jumping = false;
      schedule();
    }
  }

  // "51–100 of 1,900" -> { from: 51, to: 100, total: 1900 }. Total is 0 for "of many".
  function readRange(bar) {
    const text = bar.querySelector(SEL.pageRange)?.textContent || "";
    const num = "\\d{1,3}(?:[.,\\s]\\d{3})+|\\d+";
    const range = new RegExp(`(${num})\\s*[-–—]\\s*(${num})`).exec(text);
    if (!range) return null;
    const toNumber = (s) => +s.replace(/\D/g, "");
    const rest = new RegExp(num).exec(text.replace(range[0], " | "));
    return { from: toNumber(range[1]), to: toNumber(range[2]), total: rest ? toNumber(rest[0]) : 0 };
  }

  function learnPageSize({ from, to, total }, page) {
    const known = (n) => GMAIL_SIZES.split(",").includes(String(n)) && n;
    // Any page but the last is full. On the last one, work it out from where it starts.
    if (to !== total) pageSize = known(to - from + 1) || pageSize;
    else if (!pageSize && page > 1) pageSize = known((from - 1) / (page - 1)) || 0;
  }

  const findSizeField = () =>
    all("select").find((field) => [...field.options].map((o) => o.text.trim()).join() === GMAIL_SIZES);
  const findSaveButton = () =>
    all(SEL.saveSettings)[0] || all("button").find((b) => b.textContent.trim().toLowerCase() === "save changes");

  function setField(field, index) {
    field.selectedIndex = index;
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // Gmail has this setting, but only deep in its settings page. This opens that page,
  // changes the one field, saves, and comes back.
  async function savePageSize(size) {
    const { base, isInbox } = readAddress();
    const back = isInbox ? "#inbox" : base; // page 3 won't be the same page any more
    location.hash = "#settings/general";
    try {
      const field = await waitFor(findSizeField, 10000);
      if (!field) return false;
      const before = field.selectedIndex;
      const wanted = [...field.options].findIndex((o) => o.text.trim() === String(size));
      if (wanted === before) return true;
      setField(field, wanted);
      const save = await waitFor(() => {
        const b = findSaveButton();
        return b && !b.disabled && b.getAttribute("aria-disabled") !== "true" && b;
      });
      if (!save) {
        setField(field, before); // so Gmail doesn't ask about unsaved changes
        return false;
      }
      press(save);
      return !!(await waitFor(() => !findSizeField(), 10000)); // Gmail leaves settings once saved
    } finally {
      location.hash = back;
    }
  }

  function makePager() {
    const pager = document.createElement("div");
    pager.className = "gq-pager";

    const box = document.createElement("input");
    box.className = "gq-page";
    box.inputMode = "numeric";
    box.autocomplete = "off";
    box.title = "Type a page number and press Enter";
    box.setAttribute("aria-label", "Page number");
    box.addEventListener("focus", () => box.select());
    box.addEventListener("change", () => {
      const max = +pager.dataset.pages || Infinity;
      const wanted = /^\s*\d+\s*$/.test(box.value) ? Math.min(Math.max(+box.value, 1), max) : 0;
      box.blur();
      if (wanted && wanted !== +pager.dataset.page) goToPage(wanted);
      schedule(); // puts the real page number back if that wasn't one
    });

    const total = document.createElement("span");
    total.className = "gq-total";
    const size = document.createElement("select");
    size.className = "gq-size";
    size.title = "Emails per page";
    size.setAttribute("aria-label", "Emails per page");
    size.addEventListener("change", () => onPageSize(size));

    pager.append("Page", box, total, size);
    return pager;
  }

  function fillSizes(menu) {
    if (menu.dataset.size === String(pageSize)) return;
    menu.dataset.size = pageSize;
    menu.replaceChildren();
    if (!pageSize) {
      const hint = new Option("Per page", "", true, true);
      hint.disabled = hint.hidden = true;
      menu.add(hint);
    }
    const sizes = !pageSize || PAGE_SIZES.includes(pageSize) ? PAGE_SIZES : [pageSize, ...PAGE_SIZES];
    for (const size of sizes) menu.add(new Option(`${size} per page`, size, false, size === pageSize));
  }

  function scanPager() {
    if (resizing) return;
    document.querySelectorAll(".gq-pager").forEach((el) => el.classList.toggle("gq-busy", jumping));
    if (jumping) return;
    const show = isOn("pagination") && all(SEL.row).length > 0;
    for (const bar of all(SEL.listToolbar)) {
      let pager = bar.querySelector(".gq-pager");
      const range = show && readRange(bar);
      if (!range) {
        pager?.remove();
        continue;
      }
      if (!pager) {
        pager = makePager();
        const markRead = bar.querySelector(".gq-read");
        if (markRead) markRead.after(pager);
        else bar.prepend(pager);
      }
      const { base, page: addressPage, isInbox } = readAddress();
      learnPageSize(range, addressPage);
      if (base === "#inbox" && range.total) inboxTotal = range.total;
      const total = range.total || (isInbox ? inboxTotal : 0); // searches only say "of many"
      const page = pageSize ? Math.floor((range.from - 1) / pageSize) + 1 : addressPage;
      let pages = 0; // 0 = unknown
      if (total && range.to >= total) pages = page;
      else if (total && pageSize) pages = Math.ceil(total / pageSize);

      const [box, totalText] = [".gq-page", ".gq-total"].map((sel) => pager.querySelector(sel));
      pager.dataset.page = page;
      if (document.activeElement !== box && box.value !== String(page)) box.value = page;
      const label = pages ? `of ${pages.toLocaleString()}` : "";
      if (totalText.textContent !== label) totalText.textContent = label;
      pager.dataset.pages = pages;
      fillSizes(pager.querySelector(".gq-size"));
    }
  }

  async function onPageSize(menu) {
    if (resizing || jumping) return;
    resizing = true;
    const size = +menu.value;
    menu.disabled = true;
    const ok = await savePageSize(size).catch(() => false);
    if (ok) pageSize = size;
    document.querySelectorAll(".gq-pager").forEach((el) => el.remove()); // rebuilt by the next scan
    resizing = false;
    schedule();
    if (!ok) alert("Gmail Tweaks couldn't change the page size. You can set it in Gmail under Settings > General > Maximum page size.");
  }

  // --- Layout ---

  const EXTRA_ROW_HEIGHT = 8;
  const root = document.documentElement;

  // Follow the theme Gmail is showing, which can differ from the computer's: light text
  // means a dark background. Until there's Gmail text to look at, use the computer's setting.
  const systemDark = matchMedia("(prefers-color-scheme: dark)");
  let gmailDark = null;

  function applyTheme() {
    const sample = all(`${SEL.pageRange} span`)[0] || all(SEL.pageRange)[0] || all(SEL.rowSubject)[0];
    const rgb = sample && getComputedStyle(sample).color.match(/^rgba?\((\d+), (\d+), (\d+)/);
    if (rgb) gmailDark = 0.299 * rgb[1] + 0.587 * rgb[2] + 0.114 * rgb[3] > 140;
    root.toggleAttribute("data-gq-dark", gmailDark ?? systemDark.matches);
  }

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

  // --- Day dividers ---

  const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

  // { label, day }. `day` is null when the date is in a language Date can't read; the
  // label is then Gmail's own date text, which still groups correctly.
  function readDay(row) {
    const el = row.querySelector(SEL.rowDate);
    const text = el?.title.replace(/[\u202f\u00a0]/g, " ").replace(/[,\s]*\d{1,2}[:.]\d{2}(?!\d).*$/, "").trim();
    if (!text) return null;
    const date = /[a-z]{3}/i.test(text) ? new Date(text) : new Date(NaN);
    if (isNaN(date)) return { label: text, day: null };
    const day = startOfDay(date);
    const today = startOfDay(new Date());
    const ago = Math.round((today - day) / 864e5); // rounded because of daylight saving
    if (ago === 0) return { label: "Today", day };
    if (ago === 1) return { label: "Yesterday", day };
    const year = day.getFullYear() === today.getFullYear() ? undefined : "numeric";
    return { label: day.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year }), day };
  }

  function makeDivider(label, row) {
    const divider = document.createElement("tr");
    divider.className = "gq-day";
    divider.dataset.label = label;
    // Gmail lays rows out as flex in some views, where a table row wouldn't stretch.
    if (getComputedStyle(row).display.includes("flex")) divider.classList.add("gq-day-flex");
    divider.classList.toggle("gq-today", label === "Today");
    const cell = document.createElement("td");
    cell.colSpan = Math.max(1, row.cells.length);
    cell.textContent = label;
    divider.append(cell);
    return divider;
  }

  function scanDays() {
    const keep = new Set();
    const lists = new Map(); // one per section, for inboxes split into several
    for (const row of isOn("dayDividers") ? all(SEL.row) : []) {
      if (!lists.has(row.parentElement)) lists.set(row.parentElement, []);
      lists.get(row.parentElement).push({ row, ...readDay(row) });
    }
    for (const rows of lists.values()) {
      // Dividers only make sense newest first, which searches by relevance aren't.
      const days = rows.filter((r) => r.day);
      if (days.some((r, i) => i && r.day > days[i - 1].day)) continue;
      let previous;
      for (const { row, label } of rows) {
        if (!label || label === previous) continue;
        previous = label;
        let divider = row.previousElementSibling;
        if (!divider?.matches(".gq-day") || divider.dataset.label !== label) {
          divider = makeDivider(label, row);
          row.before(divider);
        }
        keep.add(divider);
      }
    }
    for (const divider of document.querySelectorAll(".gq-day")) if (!keep.has(divider)) divider.remove();
  }

  function scan() {
    if (!settings) return;
    applyTheme();
    applyLayout();
    scanToolbar();
    scanPager();
    scanDays();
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
  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick", "keydown", "keypress", "keyup"]) {
    window.addEventListener(
      type,
      (e) => {
        const btn = e.target instanceof Element && e.target.closest(".gq-btn, .gq-pager, .gq-day");
        if (!btn) return;
        e.stopImmediatePropagation();
        if (btn.matches(".gq-day")) return;
        if (btn.matches(".gq-pager")) {
          if (type === "keydown" && e.key === "Escape" && e.target.matches(".gq-page")) {
            e.target.value = btn.dataset.page;
            e.target.blur();
          }
          return;
        }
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

  window.addEventListener("hashchange", schedule);
  systemDark.addEventListener("change", schedule); // Gmail may be set to follow it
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
