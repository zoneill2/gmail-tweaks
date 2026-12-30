# Tweaks for Gmail

Chrome extension with small fixes for Gmail's website. Click the extension's icon to turn each one on or off, or switch the whole thing off at the top. The icon goes grey when it's off.

## Features

- **Copy verification codes from the inbox.** Emails with a code get a copy button in their row, so you don't have to open them.
- **Copy verification codes from an open email.** Same button, above the message.
- **Mark all as read.** A button next to the page arrows shows how many emails on the page are unread and marks them all as read.
- **Hide the tab bar.** Removes the Primary / Promotions / Social strip. Off by default.
- **Taller rows.** Adds a little height to each row in the list. Off by default.

## Install

1. Clone or download this repo.
2. Go to `chrome://extensions` and turn on Developer mode.
3. Click "Load unpacked" and pick the folder.
4. Refresh Gmail.

## Notes

- The inbox copy button only appears if the code is in the subject or preview text. Otherwise, open the email.
- Promo codes are ignored.
- Mark all as read only covers the page you're on, and needs Gmail set to English.
- Hiding the tab bar doesn't change how Gmail sorts mail. Promotions, Social and the rest are still under Categories in the sidebar.
- Everything runs in the page. The extension makes no network requests of its own, and only stores your settings, in your browser.
- If the buttons stop showing up, Gmail probably changed its class names. They're at the top of `content.js` and in `style.css`.

Run the code detection tests with `node test.js`.
