# Quick Actions for Gmail

Chrome extension that adds one-click buttons to Gmail for things that should already be there.

## Features

- **Copy verification codes from the inbox.** Emails with a code get a copy button in their row, so you don't have to open them.
- **Copy verification codes from an open email.** Same button, above the message.
- **Mark all as read.** A button next to the page arrows shows how many emails on the page are unread and marks them all as read.

## Install

1. Clone or download this repo.
2. Go to `chrome://extensions` and turn on Developer mode.
3. Click "Load unpacked" and pick the folder.
4. Refresh Gmail.

## Notes

- The inbox copy button only appears if the code is in the subject or preview text. Otherwise, open the email.
- Promo codes are ignored.
- Mark all as read only covers the page you're on, and needs Gmail set to English.
- Everything runs in the page. The extension makes no network requests of its own and stores nothing.
- If the buttons stop showing up, Gmail probably changed its class names. They're at the top of `content.js`.

Run the code detection tests with `node test.js`.
