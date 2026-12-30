# Hack-Town — Hackverse Town

An interactive, playable **2D retro pixel-art RPG world** website for **Hack Community** — a student-led developer collective across India.

> **Code. Collaborate. Conquer.**

## Features

- **Playable 2D Pixel-Art Hub (`Hackverse Town`)** with textured terrain, cobblestone streets, crosswalks, lush perimeter fence, decorative koi pond with stepping-stone path, drifting clouds, rain mode with neon puddle reflections, flying HC drone, 14 wandering student builders, and a pettable town cat.
- **Walkable Mini Interior Rooms:** Step inside **About HQ** (developer lounge with whiteboard, beanbags, and Ishika & Ritam spots) and **Events** (hackathon hall with laptop tables, stage screen for OpenVerse National Hackathon, and trophy/info terminal).
- **Glassmorphic Building Modals:**
  - **About HQ** — Story, mission, and core team cards with portraits & links.
  - **Events** — Filter tabs (`All`, `Past Events`, `Upcoming`), **OpenVerse National Hackathon**, upcoming teasers, and **`+ ADD EVENT`** (saved in `localStorage`).
  - **Partners Hall** — Featured partner **React Kolkata** and **Become a Partner** CTA.
  - **Contact Desk** — Official email with copy-to-clipboard toast, interactive message form, and team quick links.
  - **Notice Board / Upcoming Gate** — Community announcements and open calls.
- **Dual-Mode Toggle:** Switch seamlessly between **`Playable World`** and **`Classic View`** right from the top navbar.
- **Hanging Pull-Cord Light Switch:** Quiet, steady, grabbable spring-physics cord that cycles **Night Hackathon Mode**, **Day Campus Mode**, and opens a **Custom Accent Color Picker** that dynamically re-lights UI modals, streetlamps, fountain water, signs, and pathways (`localStorage` persisted).
- **Interactive Extras & Easter Eggs:**
  - **Cyber-Radar Mini-Map** with click-to-teleport warp flash (collapsible on mobile).
  - **Hackverse Passport (`0/4`)** collectible badges unlocking a glowing golden pixel crown.
  - **Hidden Bug Hunt** mini-game (`3/3` unlocks Certified Debugger confetti).
  - **Builders' Wall** guestbook (`localStorage` sticky notes).
  - **Spawn-Point Avatar Customizer Kiosk** (hoodie color, auto-sync, Sunglasses / Laptop Backpack / Hoodie-Up Mode).
  - **Retro Lo-Fi Boombox** (built-in Web Audio API looping synth beat) next to the Chai Stall.
  - **CLI Terminal Arcade Cabinet** (`help`, `about`, `events`, `partners`, `contact`, `matrix`, `clear`, `team`, `chai`).
  - **Dynamic Plaza Billboard** (`DD : HH : MM` countdown via `NEXT_EVENT_DATE` in `js/engine.js`, with marquee fallback).
  - **Postcard / Screenshot Mode** (downloadable `hackverse-postcard.png`).
  - **Hand-Cursor Drag-to-Pan** camera exploration, **`[F3]` Dev Inspector**, **Weather Toggle (`CLEAR | RAIN`)**, and secret **Konami Code (`↑ ↑ ↓ ↓ ← → ← → B A`)** Party Mode.

## Tech Stack

Zero-build vanilla **HTML5 Canvas + CSS3 + JavaScript** — works directly by opening `index.html` or serving via any static HTTP server.

```
├── index.html
├── assets/
│   ├── hc-logo.png
│   ├── ishika.jpg
│   └── ritam.jpg
├── css/
│   └── styles.css
└── js/
    ├── audio.js
    ├── engine.js
    └── app.js
```

## Run Locally

Just double-click `index.html` or serve the folder over HTTP:

```powershell
# Using PowerShell (built-in on Windows, no install needed)
python -m http.server 8080
```

Then open **http://localhost:8080/**.

## Controls

- **Desktop:** `WASD` / `Arrow Keys` to walk · `SPACE` / `E` to interact · Click-and-drag to pan camera · `F3` Dev Inspector · `ESC` close modal
- **Mobile:** On-screen virtual D-pad + `A` button

## Deployed Link
https://hackcommunity-town.netlify.app/
