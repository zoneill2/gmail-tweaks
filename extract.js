// Finds the one-time code in a piece of email text. No DOM access, so it can be tested in Node.
(() => {
  const blank = (s) => " ".repeat(s.length);

  // Things that contain code-like text, or the word "code", but are never a login code.
  const IGNORE = [
    /https?:\/\/\S+/gi,
    /\S+@\S+\.\S+/g,
    /\b(?:promo(?:tion(?:al)?)?|discount|coupon|voucher|referral|gift|offer|zip|postal|area|country|qr|bar|source|dress|error|status|product|tracking|sort|tax)[ -]?codes?\b(?:\s*(?:is|:|#)?\s*[A-Z0-9-]*\d[A-Z0-9-]*)?/gi,
    /\bcode (?:review|of conduct|base|snippet|scanning)\b/gi,
  ];

  const STRONG =
    /\b(?:verification|security|confirmation|authentication|authorization|login|log-in|sign[ -]?in|access|activation|one[ -]time|single[ -]use|temporary|2fa|mfa|two[ -]factor|two[ -]step|recovery|reset|device|pickup)[ -]+(?:\w+[ -]+)?(?:code|pin|password|passcode|number)\b|\b(?:otp|passcode|2fa code)\b|verify(?:ing)? your|c[óo]digo de (?:verificaci[óo]n|seguridad|acceso|verifica[çc][ãa]o)|code de (?:v[ée]rification|s[ée]curit[ée])|codice di (?:verifica|sicurezza)|(?:best[äa]tigungs|sicherheits|verifizierungs)code|验证码|驗證碼|認証コード|인증\s?(?:번호|코드)/gi;
  const WEAK = /\b(?:code|pin|c[óo]digo|codice)\b/gi;

  const DIRECT_BEFORE =
    /(?:\b(?:code|pin|otp|passcode|password|c[óo]digo|codice)|(?:sicherheits|best[äa]tigungs|verifizierungs)code|验证码|驗證碼|認証コード|인증\s?(?:번호|코드))(?:[^.\n\d:]{0,40}?(?:\bis|\bes|\bist|\best|\bè|:|：|=|是|は))?\s*[:：]?\s*$/i;
  const DIRECT_AFTER =
    /^\s*(?:is|as|es|ist|est|-|–|—)\s+(?:your|the|tu|su|votre|ihr|dein)?\b[^.\n]{0,60}(?:code|pin|otp|passcode|password|c[óo]digo)/i;

  const BAD_BEFORE =
    /(?:\b(?:order|invoice|account|acct|card|ending(?: in)?|reference|ref|ticket|case|phone|call|text|fax|box|suite|copyright|since|receipt|jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december)\b(?:\s+(?:number|no|id|at|is))?|©)[\s#:.,()-]*$|\d(?:st|nd|rd|th)?[^\S\n]*[,()-]*[^\S\n]*$/i;
  const BAD_AFTER =
    /^[^\S\n]*(?:(?:minutes?|mins?|hours?|hrs?|days?|seconds?|secs?|users?|people|points?|usd|eur|gbp|am|pm|st|street|ave|avenue|road|rd|blvd|inc|llc)\b|\d)/i;

  const PATTERNS = [
    // 123456, G-123456
    { re: /(?<![\w$€£¥₹#.,/:+-])(?:[A-Z]{1,3}-)?(\d{4,8})(?![\w%]|[.,:/-]\d)/g, kind: "digits" },
    // 123 456, 123-456, 1234 5678
    { re: /(?<![\w$€£¥₹#.,/:+-])(\d{3}[ \u00a0-]\d{3}|\d{4}[ \u00a0-]\d{4})(?![\w%]|[ \u00a0.,:/-]\d)/g, kind: "digits" },
    // 1 2 3 4 5 6, one digit per box
    { re: /(?<![\w.,/:-])(\d(?:\s{1,4}\d){3,7})(?![\w.,/:%-])/g, kind: "digits" },
    // AB12CD, ABCD-1234, QKXV
    { re: /(?<![\w$#./:@-])([A-Z0-9]{3,5}-[A-Z0-9]{3,5}|[A-Za-z0-9]{4,10})(?![\w/@-]|\.\w)/g, kind: "alnum" },
  ];

  function nearest(spans, start, end) {
    let best = Infinity;
    for (const [s, e] of spans) best = Math.min(best, Math.max(0, s - end, start - e));
    return best;
  }
  const spansOf = (text, re) => [...text.matchAll(re)].map((m) => [m.index, m.index + m[0].length]);
  const closeness = (d) => (d <= 40 ? 3 : d <= 120 ? 2 : d <= 300 ? 1 : -5);

  function extractCode(input) {
    let text = String(input || "")
      .replace(/[\u200b-\u200f\u2060\ufeff\u00ad\u034f]/g, "")
      .slice(0, 20000);
    for (const re of IGNORE) text = text.replace(re, blank);

    const strong = spansOf(text, STRONG);
    const weak = spansOf(text, WEAK);
    if (!strong.length && !weak.length) return null;

    let best = null;
    for (const { re, kind } of PATTERNS) {
      for (const m of text.matchAll(re)) {
        const raw = m[1];
        const start = m.index;
        const end = start + m[0].length;
        const before = text.slice(Math.max(0, start - 100), start);
        const after = text.slice(end, end + 100);
        const direct = DIRECT_BEFORE.test(before) || DIRECT_AFTER.test(after);
        const ownLine = /(?:^|\n)[^\S\n]*$/.test(before) && /^[^\S\n]*(?:\n|$)/.test(after);

        if (kind === "alnum") {
          const hasDigit = /\d/.test(raw);
          if (!hasDigit && !/[A-Z]/.test(raw)) continue;
          if (!/[A-Za-z]/.test(raw)) continue; // plain digits are handled above
          const upper = raw === raw.toUpperCase();
          if (!hasDigit && !(upper && direct)) continue; // all letters: only right after "code:"
          if (!upper && !direct) continue;
          if (/^(?:HTTPS?|HTML|BELOW|HERE|THIS|YOUR|CODE|VALID|EXPIRES?|VERIFY|CONFIRM|NEVER|PLEASE|ENTER|\d+(?:min|mins|hrs?|st|nd|rd|th|am|pm|px))$/i.test(raw)) continue;
        }

        let score = Math.max(
          closeness(nearest(strong, start, end)),
          closeness(nearest(weak, start, end)) - 1
        );
        if (direct) score += 5;
        if (ownLine) score += 3;
        const value = kind === "digits" ? raw.replace(/\D/g, "") : raw;
        if (kind === "digits" && value.length === 6) score += 1;
        if (kind === "alnum") score -= 1;
        if (/^(?:19|20)\d\d$/.test(value) || /^(?:19|20)\d\d\D(?:19|20)\d\d$/.test(raw)) score -= 3;
        if (/^\d{5}$/.test(value) && /\b[A-Z]{2}\s+$/.test(before)) score -= 6; // "CA 94043"
        if (!direct && BAD_BEFORE.test(before)) score -= 6;
        if (BAD_AFTER.test(after)) score -= 8;

        if (score >= 3 && (!best || score > best.score)) best = { value, score };
      }
    }
    return best && best.value;
  }

  globalThis.gccExtractCode = extractCode;
})();
