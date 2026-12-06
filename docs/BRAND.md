# Brand assets: logo and Sprig

Where to find them: `public/brand/` in this repo. Because that folder is under `public/`, each file is also served by the site, for example `https://hr-initiative-mvp.vercel.app/brand/sprig-transparent-4096.png`.

If someone asks Claude to "pull in the logos" or "put Sprig on a slide", use these files. Do not redraw them and do not enlarge the small icons.

| File | What it is | Use it for |
| :--- | :--- | :--- |
| `public/brand/hrid-logo-gold.svg` | The app logo as a vector: a checkmark over an inbox tray, ink on gold `#D9B45E`, rounded corners | Anything that scales: slides, print, a site header. Source of truth for the logo. |
| `public/brand/hrid-logo-gold-4096.png` | The logo at 4096 by 4096 pixels, transparent corners | Presentations, large images |
| `public/brand/sprig.svg` | Sprig as a vector: manila folder with a sprout, pencil and paperclip, calm smiling face, no background | Source of truth for Sprig. Slides, print, anywhere that scales. |
| `public/brand/sprig-transparent-4096.png` | Sprig at 4096 by 4288 pixels on a transparent background | Slides and images, over any background |
| `public/brand/hrid-logo-gold-120.png` | The logo at 120 by 120 pixels | Google OAuth consent screen logo (needs a square PNG, 120 px) |
| `public/brand/sprig-app-icon-120.png` | Sprig on a cream tile at 120 by 120 pixels | Same, if you want Sprig there instead |

## Which one is which
- The gold checkmark-and-inbox is **the app's logo and favicon**. It stays legible at 16 px. The site's favicon files live in `public/favicon.*`, `public/icon-192.png` and `public/icon-512.png`.
- **Sprig** is the companion character. She is not the favicon. Her installable-app icons are `public/sprig-192.png`, `public/sprig-512.png` and `public/sprig-maskable-512.png` (cream rounded tile), and the desktop app's icons are in `desktop/sprig-app/src-tauri/icons/`.
- The animated Sprig used in the app is the React component `src/components/desk/Sprig.tsx` (an SVG with moving parts). `public/brand/sprig.svg` is its static calm pose.

## Remaking the exports
Both vectors are plain SVG. To remake a PNG at another size, render the SVG in Chromium with a transparent background (Playwright `page.screenshot({ omitBackground: true })`) with the SVG's width and height set to the size you want. Sprig's `viewBox` is `3.5 3.5 53 55.5`, so keep that aspect ratio.

## Rules
- Do not recolor the logo or put a drop shadow on Sprig.
- Sprig's face stays the calm smile. The open mouth and laugh faces are for the live app only.
- Origin of the Sprig idea: David Keys (Group 40), who built the first Sprig video tour. Mo picked the folder design (option C, Dec 5).
