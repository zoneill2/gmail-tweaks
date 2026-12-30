(() => {
  // Gmail's class names. If Gmail changes its markup, this is the part to update.
  const SEL = {
    row: "tr.zA",
    rowSubject: ".bog",
    rowSnippet: ".y2",
    rowTitle: ".y6",
    body: ".a3s",
    openSubject: "h2.hP",
  };
  const extract = globalThis.gccExtractCode;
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
    b.className = `gcc-btn ${extraClass}`;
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
    sync(row.querySelector(".gcc-btn"), code, () => title.before(makeButton(code, "gcc-row")));
  }

  function scanBody(body) {
    if (!body.getClientRects().length) return; // collapsed message
    const subject = document.querySelector(SEL.openSubject)?.textContent || "";
    const code = codeFor(body, `${subject}\n${body.textContent}`, () => {
      const text = body.innerText;
      return extract(text) || extract(`${subject}\n${text}`);
    });
    const prev = body.previousElementSibling;
    sync(prev?.classList.contains("gcc-btn") ? prev : null, code, () =>
      body.before(makeButton(code, "gcc-open"))
    );
  }

  function scan() {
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

  async function onClick(btn) {
    const ok = await copy(btn.dataset.code);
    btn.textContent = ok ? "Copied ✓" : "Copy failed";
    btn.classList.toggle("gcc-done", ok);
    clearTimeout(btn.gccTimer);
    btn.gccTimer = setTimeout(() => {
      btn.textContent = `Copy ${btn.dataset.code}`;
      btn.classList.remove("gcc-done");
    }, 1500);
  }

  // Capture on window so Gmail never sees the event; otherwise clicking would open the email.
  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick", "keydown", "keyup"]) {
    window.addEventListener(
      type,
      (e) => {
        const btn = e.target instanceof Element && e.target.closest(".gcc-btn");
        if (!btn) return;
        e.stopImmediatePropagation();
        if (type === "click") {
          e.preventDefault();
          onClick(btn);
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
  schedule();
})();
