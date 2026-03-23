# ChatGPT Usage Card

A practical desktop utility for macOS that shows your ChatGPT Codex usage limits as simple progress bars.

It opens ChatGPT in its own app session, reads the usage page, and extracts plain usage lines like:

- 5 hour usage limit
- Weekly usage limit
- Credits

## Why this exists

The usage page is useful, but checking it manually gets old. This app keeps the important numbers in a small movable window so you can glance at them while you work.

## Current approach

This project is built with Electron for speed and portability.

- lightweight utility window
- refresh button
- separate in-app login session
- practical parser focused on usage limits instead of brittle UI details

## Requirements

- macOS
- Node.js 18+
- a ChatGPT account with access to the usage page

## Install

```bash
git clone https://github.com/YOUR_USERNAME/chatgpt-usage-card.git
cd chatgpt-usage-card
npm install
npm start
```

## First run

1. Launch the app.
2. Click **Open login**.
3. Sign in to ChatGPT in the app window.
4. If your passkey does not work in that embedded login flow, use your regular account password instead.
5. After login completes, click the **Refresh** button to pull in the usage bars.

## Notes

- This uses the app's own authenticated session, not Safari.
- In testing, Google auth worked more reliably with the actual account password than with a passkey inside the app login window.
- After logging in, you may need to press **Refresh** once before the bars appear.
- It depends on the current ChatGPT usage page text structure.
- If OpenAI changes the page, the parser may need an update.
- This is not affiliated with OpenAI.

## Project structure

- `main.js` — Electron main process and scraper window
- `preload.js` — safe renderer bridge
- `renderer/` — utility window UI

## Roadmap

- save window position and size
- package as a standalone `.app`
- optional always-on-top toggle
- better labeling when additional limits appear

## License

MIT
