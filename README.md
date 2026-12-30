# Gmail Code Copy

Chrome extension that adds a copy button to Gmail emails containing a verification code. It shows up in the inbox row and in the open email. The mobile app does this, the website doesn't.

## Install

1. Clone or download this repo.
2. Go to `chrome://extensions` and turn on Developer mode.
3. Click "Load unpacked" and pick the folder.
4. Refresh Gmail.

## Notes

- The inbox button only appears if the code is in the subject or preview text. Otherwise, open the email.
- Promo codes are ignored.
- Everything runs in the page. No network requests, nothing stored.
- If the buttons stop showing up, Gmail probably changed its class names. They're at the top of `content.js`.

Run the code detection tests with `node test.js`.
