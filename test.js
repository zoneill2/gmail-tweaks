// Run with: node test.js
require("./extract.js");
const cases = [
  ["Your verification code is 482913", "482913"],
  ["G-739201 is your Google verification code", "739201"],
  ["482 913 is your Zoom one-time code", "482913"],
  ["Your Slack confirmation code\nXK4-9PQ\nExpires soon", "XK4-9PQ"],
  ["Hello, here is your Steam access code:\n\nQKTVX\n\nThanks", "QKTVX"],
  ["Verify your email\nEnter this code to continue\n\n1\n2\n3\n4\n5\n6\n\nExpires in 10 minutes", "123456"],
  ["Your OTP is 2024. Valid for 10 minutes.", "2024"],
  ["Use 5512 as your login code", "5512"],
  ["Order 88213344. Your pickup code: 7741", "7741"],
  ["Your security code\nWe got a request at 10:45 on Dec 30, 2026.\n\n093412\n\n© 2026 Acme, Mountain View, CA 94043", "093412"],
  ["Tu código de verificación es 554433", "554433"],
  ["您的验证码是 339201", "339201"],
  ["Your temporary password: a8Fk29xQ", "a8Fk29xQ"],
  ["Use promo code SAVE20 at checkout", null],
  ["Your discount code is 482913", null],
  ["Your order 48291355 has shipped", null],
  ["Never share your security code. Call 555-123-4567. © 2026 Bank, CA 94043", null],
  ["We changed your security code settings on December 30, 2026", null],
  ["Your verification code will arrive soon. It expires in 1440 minutes", null],
  ["Meeting moved to 2026, code review at 1500", null],
  ["PIN changed for card ending in 4432", null],
  ["Please use the code BELOW to sign in", null],
  ["Lunch tomorrow?", null],
];
let failed = 0;
for (const [text, want] of cases) {
  const got = gccExtractCode(text);
  if (got !== want) { failed++; console.log("FAIL", JSON.stringify(text), "want", want, "got", got); }
}
console.log(`${cases.length - failed}/${cases.length} passed`);
process.exitCode = failed ? 1 : 0;
