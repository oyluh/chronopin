# ChronoPin — Persistent Worldwide Clock

A lightweight, zero-installation world clock web app deployable for free on **Vercel**, **Netlify**, **Cloudflare Pages**, or **GitHub Pages**.

## Features

- **All Worldwide Timezones (400+ IANA Zones)**: Search by city, continent, UTC offset (`UTC+8`), or abbreviation (`EST`, `JST`, `PHT`, `GMT`), and keep only the timezones you want.
- **Pin to Screen (Zero Installation)**: Click **Pin to Screen** to float your selected clocks persistently above other apps — resizable, themeable, and exitable:
  - **Always-on-Top Window (Document Picture-in-Picture)** on Chrome, Edge, and Opera desktop.
  - **Video Picture-in-Picture** universal always-on-top fallback for Safari / Chrome / Edge.
  - **Pop-Out Window** resizable desktop fallback for Firefox and all desktop browsers.
  - **In-Page Floating Widget** draggable & corner-resizable overlay for mobile/tablets.
- **Full Theme & Display Customization**: 8 curated themes (including Pure OLED & Paper & Ink), custom color pickers (background, card surface, clock digits, accent, text), Digital / Analog / Hybrid clock styles, 4 typography choices, corner roundness, opacity, and font scale.
- **Thoughtful Extras**: Inline custom labels/nicknames, reorder clocks, Day/Night & 9–5 Business Hours indicators, Meeting Time Planner slider, local auto-save, and shareable setup URLs.

## Local Development

```bash
npm install
npm run dev
```

## Deploy for Free

### Vercel
1. Push this folder to a GitHub repository (or run `npx vercel` inside this directory).
2. Import the repository on [vercel.com](https://vercel.com) — `vercel.json` is preconfigured.

### Netlify
1. Run `npm run build` and drag-and-drop the `dist/` folder directly onto [app.netlify.com/drop](https://app.netlify.com/drop), **or** connect your Git repository (`netlify.toml` is preconfigured).
