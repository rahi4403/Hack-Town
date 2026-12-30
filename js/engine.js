/* ==========================================================================
   HACKVERSE TOWN — 16-Bit Pixel-Art RPG Canvas Engine
   Original layout, smooth camera follow, AABB collisions, Dark/Light palettes,
   dynamic CSS accent tinting, living props, NPC builders, and minimap.
   ========================================================================== */

(function () {
  "use strict";

  const WORLD_W = 1024;
  const WORLD_H = 768;
  const TILE = 16;
  // Set an ISO date string (e.g. "2027-02-15T10:00:00+05:30") for a live DD : HH : MM countdown,
  // or leave as null to show the automatic glowing marquee fallback.
  const NEXT_EVENT_DATE = null;

  function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    if (clean.length !== 6) return { r: 37, g: 99, b: 235 };
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }

  function rgba(rgb, a) {
    return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${a})`;
  }

  function mixRgb(a, b, t) {
    return {
      r: Math.round(a.r + (b.r - a.r) * t),
      g: Math.round(a.g + (b.g - a.g) * t),
      b: Math.round(a.b + (b.b - a.b) * t),
    };
  }

  function rgbStr(c) {
    return `rgb(${c.r}, ${c.g}, ${c.b})`;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  class HackverseEngine {
    constructor(canvas, minimapCanvas, callbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", { alpha: false });
      this.minimapCanvas = minimapCanvas;
      this.mctx = minimapCanvas ? minimapCanvas.getContext("2d") : null;
      this.callbacks = callbacks || {};

      // Offscreen virtual canvas for crisp pixel-art rendering
      this.buffer = document.createElement("canvas");
      this.bctx = this.buffer.getContext("2d", { alpha: false });

      this.theme = "dark";
      this.accentHex = "#2563EB";
      this.accentRgb = hexToRgb(this.accentHex);
      this.accentBright = mixRgb(this.accentRgb, { r: 255, g: 255, b: 255 }, 0.35);
      this.accentDeep = mixRgb(this.accentRgb, { r: 8, g: 12, b: 28 }, 0.55);

      this.isPlaying = false;
      this.isModalOpen = false;
      this.isTouch = false;
      this.hoveredBuilding = null;
      this.nearbyBuilding = null;
      this.lastNearbyId = null;

      // View & Zoom
      this.viewW = 1280;
      this.viewH = 720;
      this.zoom = 1.6;
      this.camX = WORLD_W / 2;
      this.camY = WORLD_H / 2 - 20;

      // Player state
      this.player = {
        x: 512,
        y: 468,
        vx: 0,
        vy: 0,
        w: 14,
        h: 12,
        speed: 126,
        facing: "up", // up, down, left, right
        state: "IDLE",
        animTime: 0,
        stepAccum: 0,
        blinkTimer: 2.8,
        blinking: false,
      };

      // Input state
      this.keys = new Set();
      this.touchDirs = { up: false, down: false, left: false, right: false };

      // Time / FPS
      this.time = 0;
      this.lastTs = 0;
      this.fps = 60;
      this.fpsAccum = 0;
      this.fpsFrames = 0;

      // Define original Hackverse Town buildings
      this.buildings = [
        {
          id: "about",
          label: "About HQ",
          prompt: "Open About HQ",
          x: 422,
          y: 96,
          w: 180,
          h: 158,
          collider: { x: 426, y: 128, w: 172, h: 124 },
          door: { x: 512, y: 256 },
          trigger: { x: 472, y: 242, w: 80, h: 52 },
          warpPos: { x: 512, y: 278 },
          warpFacing: "up",
          shortLabel: "HQ",
        },
        {
          id: "events",
          label: "Events",
          prompt: "Open Events",
          x: 686,
          y: 182,
          w: 224,
          h: 150,
          collider: { x: 690, y: 206, w: 216, h: 124 },
          door: { x: 798, y: 334 },
          trigger: { x: 750, y: 318, w: 96, h: 52 },
          warpPos: { x: 798, y: 356 },
          warpFacing: "up",
          shortLabel: "EVENTS",
        },
        {
          id: "partners",
          label: "Partners Hall",
          prompt: "Open Partners Hall",
          x: 112,
          y: 206,
          w: 192,
          h: 146,
          collider: { x: 118, y: 234, w: 180, h: 114 },
          door: { x: 208, y: 352 },
          trigger: { x: 164, y: 338, w: 88, h: 52 },
          warpPos: { x: 208, y: 374 },
          warpFacing: "up",
          shortLabel: "HUB",
        },
        {
          id: "contact",
          label: "Contact Desk",
          prompt: "Open Contact Desk",
          x: 692,
          y: 448,
          w: 172,
          h: 124,
          collider: { x: 696, y: 470, w: 164, h: 100 },
          door: { x: 778, y: 572 },
          trigger: { x: 734, y: 558, w: 88, h: 52 },
          warpPos: { x: 778, y: 594 },
          warpFacing: "up",
          shortLabel: "COMMS",
        },
        {
          id: "notice",
          label: "Notice Board",
          prompt: "Read Upcoming Gate",
          x: 416,
          y: 534,
          w: 192,
          h: 92,
          collider: { x: 434, y: 560, w: 156, h: 42 },
          door: { x: 512, y: 558 },
          trigger: { x: 432, y: 510, w: 160, h: 126 },
          warpPos: { x: 512, y: 538 },
          warpFacing: "down",
          shortLabel: "GATE",
        },
      ];

      // Central HC Fountain
      this.fountain = { x: 512, y: 392, r: 34 };

      // Core Team NPCs (Ishika Pandey & Ritam Pal) standing near About HQ
      this.coreNpcs = [
        {
          id: "ishika",
          kind: "npc",
          name: "Ishika Pandey",
          shortLabel: "ISHIKA",
          prompt: "Talk to Ishika",
          role: "Core Team / Organizer",
          greeting: "Hey! Working on your first build? Check out OpenVerse Arena!",
          x: 454,
          y: 286,
          hoodie: "#F43F5E",
          hair: "#1E1B2E",
          facing: "down",
          phone: "6296528421",
          email: "rahi7102005@gmail.com",
          linkedin: "https://www.linkedin.com/in/ishika-pandey-3b9700366/",
          photo: "assets/ishika.jpg",
          trigger: { x: 428, y: 262, w: 52, h: 52 },
        },
        {
          id: "ritam",
          kind: "npc",
          name: "Ritam Pal",
          shortLabel: "RITAM",
          prompt: "Talk to Ritam",
          role: "Core Team / Organizer",
          greeting: "Yo! Got an idea or want to partner up? Let's ship it together!",
          x: 570,
          y: 286,
          hoodie: "#06B6D4",
          hair: "#0F172A",
          facing: "down",
          phone: "6290 721 531",
          email: "ritamesh2006@gmail.com",
          linkedin: "https://www.linkedin.com/in/ritam-pal-6a7809253/",
          photo: "assets/ritam.jpg",
          trigger: { x: 544, y: 262, w: 52, h: 52 },
        },
      ];

      // Scene state ("town" | "interior-about" | "interior-events") + smooth fade
      this.scene = "town";
      this.fadeAlpha = 0;
      this.savedTownPos = { x: 512, y: 280 };
      this.roomPlayer = { x: 180, y: 196, facing: "up", state: "IDLE", animTime: 0 };
      this.roomW = 360;
      this.roomH = 240;

      // Boombox music notes & Passport Crown state
      this.boomboxOn = false;
      this.musicNotes = [];
      this.noteTimer = 0;
      this.hasCrown = false;

      // Interactive Booths & Easter Eggs
      this.interactables = [
        {
          id: "boombox",
          kind: "boombox",
          label: "Lo-Fi Boombox",
          shortLabel: "♪",
          prompt: "Toggle Lo-Fi Beat",
          x: 306,
          y: 440,
          w: 22,
          h: 18,
          collider: { x: 306, y: 444, w: 22, h: 14 },
          trigger: { x: 294, y: 432, w: 46, h: 46 },
        },
        {
          id: "chai-stall",
          kind: "chai",
          label: "Chai Stall",
          shortLabel: "CHAI",
          prompt: "Grab Chai (+10 Caffeine)",
          x: 244,
          y: 428,
          w: 56,
          h: 36,
          collider: { x: 246, y: 438, w: 52, h: 24 },
          trigger: { x: 234, y: 424, w: 76, h: 64 },
        },
        {
          id: "arcade-terminal",
          kind: "terminal",
          label: "CLI Terminal",
          shortLabel: ">_",
          prompt: "Use CLI Terminal",
          x: 622,
          y: 424,
          w: 28,
          h: 36,
          collider: { x: 624, y: 434, w: 24, h: 24 },
          trigger: { x: 608, y: 418, w: 58, h: 62 },
        },
        {
          id: "builders-wall",
          kind: "wall",
          label: "Builders' Wall",
          shortLabel: "WALL",
          prompt: "Sign Builders' Wall",
          x: 318,
          y: 308,
          w: 66,
          h: 36,
          collider: { x: 320, y: 318, w: 62, h: 24 },
          trigger: { x: 308, y: 304, w: 86, h: 66 },
        },
        {
          id: "wardrobe-kiosk",
          kind: "wardrobe",
          label: "Avatar Kiosk",
          shortLabel: "LOOK",
          prompt: "Customize Avatar",
          x: 430,
          y: 484,
          w: 32,
          h: 34,
          collider: { x: 432, y: 494, w: 28, h: 22 },
          trigger: { x: 416, y: 476, w: 62, h: 64 },
        },
      ];

      // Hidden "Bug Hunt" Mini-Game (3 tiny glowing pixel bugs!)
      this.bugs = [
        { id: "bug1", x: 374, y: 230, squashed: false, phase: 0.2 },  // behind tree near plaza
        { id: "bug2", x: 214, y: 444, squashed: false, phase: 1.5 },  // beside chai stall
        { id: "bug3", x: 882, y: 344, squashed: false, phase: 2.8 },  // near Events stadium
      ];

      // Weather ("clear" | "rain"), Rain streaks, Puddles, Floating Code Particles, Confetti, & Party Mode
      this.weather = "clear";
      this.rainDrops = Array.from({ length: 95 }, () => ({
        x: Math.random() * 680,
        y: Math.random() * 440,
        len: 8 + Math.random() * 8,
        spd: 240 + Math.random() * 110,
      }));
      this.splashes = [];
      this.puddles = [
        { x: 500, y: 300, rx: 14, ry: 5 },
        { x: 332, y: 392, rx: 16, ry: 6 },
        { x: 682, y: 392, rx: 18, ry: 6 },
        { x: 512, y: 500, rx: 15, ry: 5 },
        { x: 778, y: 480, rx: 12, ry: 4 },
      ];
      this.codeParticles = Array.from({ length: 14 }, (_, i) => ({
        x: 340 + Math.random() * 344,
        y: 250 + Math.random() * 280,
        vy: -5 - Math.random() * 6,
        vx: (Math.random() - 0.5) * 6,
        glyph: ["{ }", ";", "</>"][i % 3],
        phase: Math.random() * Math.PI * 2,
      }));
      this.confetti = [];
      this.partyTimer = 0;

      // Player Avatar Customization
      this.avatar = {
        hoodieColor: "#2563EB",
        syncAccent: true,
        accessory: "backpack", // none | sunglasses | backpack | hoodie-up
      };

      // Live Status Scrolling Billboard spanning the south edge of central plaza
      this.billboard = {
        x: 424,
        y: 446,
        w: 176,
        h: 20,
        text: "NEXT SPRINT: DROPPING SOON  •  JOIN HACK COMMUNITY  •  ",
      };

      // Binary footprints, steam wisps, and floating feedback texts (+10 Caffeine!)
      this.footprints = [];
      this.steamPuffs = [];
      this.floatTexts = [];
      this.steamTimer = 0;

      // Static world props — organic clusters of 2–3 trees with varied sizes & shades!
      this.trees = [
        // NW Pond grove cluster
        { x: 64, y: 84, s: 1.18, shade: 0 }, { x: 88, y: 98, s: 0.92, shade: 1 },
        { x: 238, y: 76, s: 1.12, shade: 2 }, { x: 266, y: 88, s: 0.88, shade: 0 },
        { x: 326, y: 82, s: 1.05, shade: 1 }, { x: 350, y: 94, s: 0.82, shade: 2 },
        // NE grove clusters
        { x: 668, y: 80, s: 1.14, shade: 1 }, { x: 696, y: 92, s: 0.86, shade: 0 },
        { x: 768, y: 74, s: 1.2, shade: 2 }, { x: 798, y: 86, s: 0.92, shade: 1 },
        { x: 880, y: 82, s: 1.12, shade: 0 }, { x: 912, y: 96, s: 0.94, shade: 2 }, { x: 954, y: 118, s: 1.08, shade: 1 },
        // West edge cluster
        { x: 56, y: 196, s: 1.06, shade: 0 }, { x: 76, y: 218, s: 0.84, shade: 2 },
        { x: 54, y: 332, s: 1.15, shade: 1 }, { x: 74, y: 356, s: 0.88, shade: 0 },
        { x: 58, y: 478, s: 1.1, shade: 2 }, { x: 82, y: 498, s: 0.86, shade: 1 },
        { x: 66, y: 626, s: 1.18, shade: 0 }, { x: 96, y: 644, s: 0.92, shade: 2 },
        // South border clusters
        { x: 178, y: 672, s: 1.14, shade: 1 }, { x: 206, y: 662, s: 0.88, shade: 0 },
        { x: 298, y: 668, s: 1.08, shade: 2 }, { x: 326, y: 678, s: 0.84, shade: 1 },
        { x: 698, y: 672, s: 1.12, shade: 0 }, { x: 726, y: 664, s: 0.86, shade: 2 },
        { x: 828, y: 674, s: 1.16, shade: 1 }, { x: 856, y: 662, s: 0.9, shade: 0 },
        { x: 942, y: 622, s: 1.1, shade: 2 }, { x: 958, y: 468, s: 1.08, shade: 1 }, { x: 958, y: 318, s: 1.05, shade: 0 },
        // Courtyard natural accents
        { x: 368, y: 210, s: 0.92, shade: 1 }, { x: 388, y: 222, s: 0.72, shade: 2 },
        { x: 644, y: 210, s: 0.9, shade: 0 }, { x: 664, y: 224, s: 0.74, shade: 1 },
        { x: 326, y: 480, s: 0.92, shade: 2 },
        { x: 142, y: 554, s: 0.96, shade: 0 }, { x: 164, y: 568, s: 0.76, shade: 1 },
        { x: 282, y: 590, s: 0.9, shade: 2 },
        { x: 908, y: 526, s: 0.92, shade: 0 }, { x: 928, y: 540, s: 0.74, shade: 1 },
      ];

      // Lush berry bushes framing perimeter & pathways
      this.bushes = [
        { x: 122, y: 162 }, { x: 146, y: 166 }, { x: 294, y: 144 }, { x: 384, y: 146 },
        { x: 632, y: 146 }, { x: 726, y: 144 }, { x: 856, y: 144 },
        { x: 84, y: 286 }, { x: 84, y: 416 }, { x: 98, y: 586 },
        { x: 396, y: 658 }, { x: 616, y: 658 }, { x: 906, y: 388 }, { x: 904, y: 604 },
        // Decorative hedge rows flanking Partners Hall
        { x: 128, y: 360 }, { x: 146, y: 360 }, { x: 268, y: 360 }, { x: 286, y: 360 },
      ];

      // Decorative NW pixel pond / stream corner
      this.pond = { x: 158, y: 118, rx: 46, ry: 24 };

      // Cozy café seating cluster next to the Chai Stall
      this.cafeTables = [
        { x: 244, y: 484, stripe: "#D97706" },
        { x: 296, y: 484, stripe: "#0284C7" },
      ];

      this.serverLamps = [
        { x: 452, y: 332, phase: 0.0 }, { x: 572, y: 332, phase: 1.1 },
        { x: 452, y: 452, phase: 2.3 }, { x: 572, y: 452, phase: 3.4 },
        { x: 336, y: 344, phase: 0.7 }, { x: 644, y: 344, phase: 1.9 },
        { x: 644, y: 440, phase: 2.8 }, { x: 366, y: 562, phase: 0.4 },
        { x: 658, y: 562, phase: 1.6 }, { x: 416, y: 282, phase: 2.2 },
        { x: 608, y: 282, phase: 3.1 }, { x: 214, y: 444, phase: 1.2 },
      ];

      this.benches = [
        { x: 432, y: 378, orient: "v" },
        { x: 582, y: 378, orient: "v" },
        { x: 194, y: 500, orient: "h" },
        { x: 256, y: 500, orient: "h" },
        { x: 648, y: 518, orient: "h" },
        { x: 146, y: 152, orient: "h" }, // Cozy bench overlooking the pond!
      ];

      // Pettable Town Cat lounging near the Chai Stall / café umbrellas
      this.cat = {
        x: 270,
        y: 472,
        purrTimer: 0,
        hearts: [],
      };

      // Occasional Flying HC Drone cruising across the town sky every 12–15 seconds
      this.drone = {
        active: false,
        x: -40,
        y: 260,
        vx: 62,
        cooldown: 6.5, // First flyby soon so visitors see it quickly!
      };

      this.holoSigns = [
        { x: 372, y: 282, text: "</>", phase: 0.0 },
        { x: 646, y: 274, text: "{ }", phase: 1.4 },
        { x: 266, y: 434, text: "API", phase: 2.2 },
        { x: 636, y: 486, text: "01", phase: 0.8 },
        { x: 512, y: 346, text: "HC", phase: 3.1 },
      ];

      this.vendingKiosk = { x: 170, y: 454, w: 30, h: 24 };

      // Lively crowd of 14 student builders strolling around every district of Hackverse Town!
      this.npcs = [
        // Central Plaza & HC Fountain
        { x: 418, y: 392, base: { x: 386, y: 392 }, rangeX: 54, rangeY: 28, tx: 430, ty: 392, wait: 1.0, speed: 24, hoodie: "#38BDF8", hair: "#1E293B", facing: "right", anim: 0, bubble: "</>" },
        { x: 618, y: 384, base: { x: 614, y: 378 }, rangeX: 48, rangeY: 36, tx: 640, ty: 400, wait: 1.8, speed: 26, hoodie: "#A855F7", hair: "#451A03", facing: "down", anim: 0, bubble: "☕" },
        { x: 468, y: 356, base: { x: 462, y: 344 }, rangeX: 30, rangeY: 18, tx: 488, ty: 344, wait: 0.9, speed: 22, hoodie: "#F43F5E", hair: "#1E1B2E", facing: "right", anim: 0, bubble: "🚀" },
        { x: 562, y: 422, base: { x: 566, y: 424 }, rangeX: 34, rangeY: 20, tx: 540, ty: 430, wait: 2.1, speed: 20, hoodie: "#F59E0B", hair: "#292524", facing: "left", anim: 0, bubble: "JS" },
        // Outside About HQ
        { x: 438, y: 274, base: { x: 446, y: 284 }, rangeX: 44, rangeY: 18, tx: 486, ty: 282, wait: 1.3, speed: 23, hoodie: "#22C55E", hair: "#0F172A", facing: "right", anim: 0, bubble: "git" },
        { x: 590, y: 292, base: { x: 594, y: 288 }, rangeX: 46, rangeY: 18, tx: 556, ty: 294, wait: 1.7, speed: 25, hoodie: "#EC4899", hair: "#3B0764", facing: "left", anim: 0, bubble: "AI" },
        // East road & outside Events Stadium
        { x: 706, y: 382, base: { x: 720, y: 382 }, rangeX: 78, rangeY: 18, tx: 786, ty: 382, wait: 0.6, speed: 30, hoodie: "#6366F1", hair: "#111827", facing: "right", anim: 0, bubble: "🔥" },
        { x: 784, y: 356, base: { x: 798, y: 356 }, rangeX: 52, rangeY: 16, tx: 836, ty: 356, wait: 1.5, speed: 24, hoodie: "#06B6D4", hair: "#422006", facing: "left", anim: 0, bubble: "{ }" },
        { x: 856, y: 392, base: { x: 856, y: 394 }, rangeX: 40, rangeY: 22, tx: 828, ty: 388, wait: 2.2, speed: 21, hoodie: "#EAB308", hair: "#1E293B", facing: "down", anim: 0, bubble: "01" },
        // West road, Partners Hall & Pond walkway
        { x: 244, y: 386, base: { x: 258, y: 386 }, rangeX: 66, rangeY: 16, tx: 312, ty: 386, wait: 0.8, speed: 28, hoodie: "#14B8A6", hair: "#1E1B2E", facing: "right", anim: 0, bubble: "CSS" },
        { x: 182, y: 184, base: { x: 174, y: 182 }, rangeX: 28, rangeY: 22, tx: 162, ty: 166, wait: 2.5, speed: 18, hoodie: "#FB7185", hair: "#451A03", facing: "up", anim: 0, bubble: "♥" },
        // Dev Garden / Chai Stall crowd
        { x: 264, y: 472, base: { x: 268, y: 492 }, rangeX: 48, rangeY: 24, tx: 298, ty: 498, wait: 1.9, speed: 20, hoodie: "#F97316", hair: "#0F172A", facing: "right", anim: 0, bubble: "☕" },
        // South Gate & Contact Desk lane
        { x: 360, y: 516, base: { x: 332, y: 516 }, rangeX: 56, rangeY: 18, tx: 380, ty: 518, wait: 1.4, speed: 24, hoodie: "#10B981", hair: "#0F172A", facing: "left", anim: 0, bubble: "⚡" },
        { x: 758, y: 520, base: { x: 762, y: 540 }, rangeX: 28, rangeY: 46, tx: 774, ty: 580, wait: 1.2, speed: 25, hoodie: "#8B5CF6", hair: "#27272A", facing: "down", anim: 0, bubble: "✉" },
      ];

      // Colliders (buildings + fountain + kiosk + booths + map borders)
      this.colliders = [
        ...this.buildings.map((b) => b.collider),
        ...this.interactables.map((it) => it.collider),
        { x: 478, y: 360, w: 68, h: 64 }, // Fountain basin
        { x: 168, y: 458, w: 34, h: 20 }, // Vending kiosk
        // Outer perimeter fences/hedges
        { x: 0, y: 0, w: WORLD_W, h: 52 },
        { x: 0, y: WORLD_H - 48, w: WORLD_W, h: 48 },
        { x: 0, y: 0, w: 42, h: WORLD_H },
        { x: WORLD_W - 42, y: 0, w: 42, h: WORLD_H },
      ];

      // Stars (dark mode) & Ambient particles (fireflies / petals)
      this.stars = Array.from({ length: 70 }, () => ({
        x: Math.random() * WORLD_W,
        y: Math.random() * WORLD_H,
        r: Math.random() > 0.7 ? 2 : 1,
        p: Math.random() * Math.PI * 2,
      }));

      this.ambient = Array.from({ length: 34 }, () => ({
        x: 60 + Math.random() * (WORLD_W - 120),
        y: 60 + Math.random() * (WORLD_H - 120),
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.5) * 10 - 3,
        phase: Math.random() * Math.PI * 2,
        size: Math.random() > 0.65 ? 2 : 1.5,
      }));

      this.clouds = [
        { x: 80, y: 140, w: 210, h: 70, s: 12 },
        { x: 520, y: 310, w: 250, h: 86, s: 9 },
        { x: 820, y: 520, w: 190, h: 64, s: 14 },
      ];

      // Transient particles (dust puffs & warp rings)
      this.particles = [];
      this.warpRings = [];

      // Hand-cursor drag-to-pan camera state (look freely around the town!)
      this.panX = 0;
      this.panY = 0;
      this.isPanning = false;
      this.panMoved = false;
      this.panStartX = 0;
      this.panStartY = 0;
      this.panOriginX = 0;
      this.panOriginY = 0;

      // Bind listeners
      this._onResize = this.resize.bind(this);
      this._onKeyDown = this.handleKeyDown.bind(this);
      this._onKeyUp = this.handleKeyUp.bind(this);
      this._onMouseMove = this.handleMouseMove.bind(this);
      this._onClick = this.handleClick.bind(this);
      this._onPointerDown = this.handlePointerDown.bind(this);
      this._onPointerMove = this.handlePointerMove.bind(this);
      this._onPointerUp = this.handlePointerUp.bind(this);
      this._loop = this.loop.bind(this);

      window.addEventListener("resize", this._onResize);
      window.addEventListener("keydown", this._onKeyDown);
      window.addEventListener("keyup", this._onKeyUp);
      this.canvas.addEventListener("mousemove", this._onMouseMove);
      this.canvas.addEventListener("click", this._onClick);
      this.canvas.addEventListener("pointerdown", this._onPointerDown);
      window.addEventListener("pointermove", this._onPointerMove);
      window.addEventListener("pointerup", this._onPointerUp);
      window.addEventListener("pointercancel", this._onPointerUp);

      this.resize();
      requestAnimationFrame(this._loop);
    }

    setTheme(theme) {
      this.theme = theme === "light" ? "light" : "dark";
    }

    setAccent(hex) {
      if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
      this.accentHex = hex.toUpperCase();
      this.accentRgb = hexToRgb(this.accentHex);
      this.accentBright = mixRgb(this.accentRgb, { r: 255, g: 255, b: 255 }, 0.38);
      this.accentDeep = mixRgb(this.accentRgb, { r: 8, g: 12, b: 28 }, 0.56);
    }

    setPlaying(flag) {
      this.isPlaying = Boolean(flag);
    }

    setModalOpen(flag) {
      this.isModalOpen = Boolean(flag);
      if (this.isModalOpen) {
        this.keys.clear();
        this.clearTouchDirs();
      }
    }

    setTouchMode(flag) {
      this.isTouch = Boolean(flag);
    }

    setTouchDir(dir, active) {
      if (dir in this.touchDirs) {
        this.touchDirs[dir] = active;
      }
    }

    clearTouchDirs() {
      this.touchDirs.up = false;
      this.touchDirs.down = false;
      this.touchDirs.left = false;
      this.touchDirs.right = false;
    }

    resize() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.viewW = w;
      this.viewH = h;

      // Crisp pixel-art zoom: comfortably zoomed on laptop and mobile
      if (w < 640) {
        this.zoom = 1.25;
      } else if (w < 1024) {
        this.zoom = 1.45;
      } else if (w < 1440) {
        this.zoom = 1.65;
      } else {
        this.zoom = 1.85;
      }

      const bw = Math.max(320, Math.ceil(w / this.zoom));
      const bh = Math.max(240, Math.ceil(h / this.zoom));
      this.buffer.width = bw;
      this.buffer.height = bh;

      this.canvas.width = w;
      this.canvas.height = h;
      this.ctx.imageSmoothingEnabled = false;
      this.bctx.imageSmoothingEnabled = false;
    }

    handleKeyDown(e) {
      const tag = (e.target && e.target.tagName) || "";
      const isTyping = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (isTyping) return;

      const key = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
        if (this.isPlaying && !this.isModalOpen) e.preventDefault();
      }

      if (!this.isPlaying || this.isModalOpen) return;

      this.keys.add(key);

      if (key === " " || key === "e" || key === "enter") {
        this.interactNearest();
      }
    }

    handleKeyUp(e) {
      this.keys.delete(e.key.toLowerCase());
    }

    screenToWorld(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const bw = this.buffer.width;
      const bh = this.buffer.height;
      const bx = (sx / rect.width) * bw;
      const by = (sy / rect.height) * bh;
      return {
        x: bx + (this.camX - bw / 2),
        y: by + (this.camY - bh / 2),
      };
    }

    findBuildingAt(wx, wy) {
      for (const b of this.buildings) {
        if (wx >= b.x - 6 && wx <= b.x + b.w + 6 && wy >= b.y - 12 && wy <= b.y + b.h + 18) {
          return b;
        }
      }
      return null;
    }

    setHasCrown(flag) {
      this.hasCrown = Boolean(flag);
    }

    enterInterior(id) {
      const b = this.buildings.find((item) => item.id === id);
      if (b) {
        this.savedTownPos = { x: b.warpPos.x, y: b.warpPos.y };
      }
      this.scene = id === "about" ? "interior-about" : "interior-events";
      this.roomPlayer = { x: this.roomW / 2, y: this.roomH - 42, facing: "up", state: "IDLE", animTime: 0 };
      this.fadeAlpha = 1;
      if (window.HackAudio) window.HackAudio.playWarp();
      if (id === "events" && this.callbacks.onBadgeUnlock) {
        this.callbacks.onBadgeUnlock("hacker");
      }
    }

    exitInterior() {
      this.scene = "town";
      this.player.x = this.savedTownPos.x;
      this.player.y = this.savedTownPos.y;
      this.player.facing = "down";
      this.panX = 0;
      this.panY = 0;
      this.fadeAlpha = 1;
      if (window.HackAudio) window.HackAudio.playWarp();
    }

    setWeather(mode) {
      this.weather = mode === "rain" ? "rain" : "clear";
    }

    setAvatar(opts) {
      if (!opts) return;
      if (typeof opts.syncAccent === "boolean") this.avatar.syncAccent = opts.syncAccent;
      if (typeof opts.hoodieColor === "string") this.avatar.hoodieColor = opts.hoodieColor;
      if (typeof opts.accessory === "string") this.avatar.accessory = opts.accessory;
    }

    getHoodieHex() {
      return this.avatar.syncAccent ? this.accentHex : this.avatar.hoodieColor;
    }

    triggerPartyMode(duration = 12) {
      this.partyTimer = Math.max(this.partyTimer, duration);
      this.spawnConfetti(110);
      this.spawnFloatText(this.player.x, this.player.y - 30, "PARTY MODE! 🚀", "#FDE047");
    }

    spawnConfetti(count = 70) {
      const colors = ["#F43F5E", "#F59E0B", "#10B981", "#38BDF8", "#8B5CF6", "#FDE047", "#FFFFFF"];
      for (let i = 0; i < count; i++) {
        this.confetti.push({
          x: Math.random() * this.buffer.width,
          y: -10 - Math.random() * 60,
          vx: (Math.random() - 0.5) * 90,
          vy: 60 + Math.random() * 110,
          size: 2 + Math.floor(Math.random() * 3),
          color: colors[i % colors.length],
          rot: Math.random() * Math.PI * 2,
          life: 3.0 + Math.random() * 1.8,
          maxLife: 4.8,
        });
      }
    }

    resetBugs() {
      for (const b of this.bugs) b.squashed = false;
      if (this.callbacks.onBugUpdate) {
        this.callbacks.onBugUpdate(0, this.bugs.length, false);
      }
    }

    squashBug(bug) {
      if (!bug || bug.squashed) return;
      bug.squashed = true;
      this.spawnFloatText(bug.x, bug.y - 14, "+1 Bug Fixed!", "#4ADE80");
      for (let i = 0; i < 12; i++) {
        const ang = (Math.PI * 2 * i) / 12;
        this.particles.push({
          x: bug.x,
          y: bug.y,
          vx: Math.cos(ang) * (24 + Math.random() * 20),
          vy: Math.sin(ang) * (18 + Math.random() * 16) - 10,
          life: 0.55,
          maxLife: 0.55,
          size: 2,
          color: i % 2 === 0 ? { r: 74, g: 222, b: 128 } : this.accentBright,
        });
      }
      if (window.HackAudio) window.HackAudio.playSuccess();
      const fixed = this.bugs.filter((b) => b.squashed).length;
      const done = fixed === this.bugs.length;
      if (done) this.spawnConfetti(90);
      if (this.callbacks.onBugUpdate) this.callbacks.onBugUpdate(fixed, this.bugs.length, done);
    }

    handleRadarClick(clientX, clientY) {
      if (!this.minimapCanvas) return false;
      const rect = this.minimapCanvas.getBoundingClientRect();
      const mx = clientX - rect.left;
      const my = clientY - rect.top;
      const sx = rect.width / WORLD_W;
      const sy = rect.height / WORLD_H;

      let best = null;
      let bestDist = 18;
      for (const b of this.buildings) {
        const cx = (b.x + b.w / 2) * sx;
        const cy = (b.y + b.h / 2) * sy;
        const d = Math.hypot(mx - cx, my - cy);
        if (d < bestDist) {
          bestDist = d;
          best = b;
        }
      }
      if (best) {
        if (this.callbacks.onWarpFlash) this.callbacks.onWarpFlash();
        this.jumpToBuilding(best.id, false);
        return best;
      }
      return false;
    }

    findTargetAt(wx, wy) {
      // Check pettable town cat
      if (Math.hypot(wx - this.cat.x, wy - this.cat.y) < 15) {
        return { kind: "cat", target: this.cat };
      }
      // Check hidden bugs first
      for (const bug of this.bugs) {
        if (!bug.squashed && Math.hypot(wx - bug.x, wy - bug.y) < 16) {
          return { kind: "bug", target: bug };
        }
      }
      // Check core NPCs
      for (const npc of this.coreNpcs) {
        if (wx >= npc.x - 14 && wx <= npc.x + 14 && wy >= npc.y - 26 && wy <= npc.y + 10) {
          return { kind: "npc", target: npc };
        }
      }
      // Check interactive booths & easter eggs
      for (const it of this.interactables) {
        if (wx >= it.x - 6 && wx <= it.x + it.w + 6 && wy >= it.y - 16 && wy <= it.y + it.h + 12) {
          return { kind: "interactable", target: it };
        }
      }
      // Check buildings
      const b = this.findBuildingAt(wx, wy);
      if (b) return { kind: "building", target: b };
      return null;
    }

    handleMouseMove(e) {
      if (!this.isPlaying || this.isModalOpen) {
        this.hoveredBuilding = null;
        this.canvas.classList.remove("hovering-building");
        return;
      }
      const p = this.screenToWorld(e.clientX, e.clientY);
      const hit = this.findTargetAt(p.x, p.y);
      this.hoveredBuilding = hit && hit.kind === "building" ? hit.target : null;
      this.canvas.classList.toggle("hovering-building", Boolean(hit));
    }

    handlePointerDown(e) {
      if (!this.isPlaying || this.isModalOpen || e.button !== 0) return;
      this.isPanning = true;
      this.panMoved = false;
      this.panStartX = e.clientX;
      this.panStartY = e.clientY;
      this.panOriginX = this.panX;
      this.panOriginY = this.panY;
      this.canvas.classList.add("panning");
    }

    handlePointerMove(e) {
      if (!this.isPanning) return;
      const dx = e.clientX - this.panStartX;
      const dy = e.clientY - this.panStartY;
      if (Math.hypot(dx, dy) > 6) {
        this.panMoved = true;
      }
      if (this.panMoved) {
        const bw = this.buffer.width;
        const bh = this.buffer.height;
        const maxPanX = Math.max(0, (WORLD_W - bw) / 2 + 40);
        const maxPanY = Math.max(0, (WORLD_H - bh) / 2 + 40);
        this.panX = clamp(this.panOriginX - dx / this.zoom, -maxPanX, maxPanX);
        this.panY = clamp(this.panOriginY - dy / this.zoom, -maxPanY, maxPanY);
      }
    }

    handlePointerUp() {
      if (!this.isPanning) return;
      this.isPanning = false;
      this.canvas.classList.remove("panning");
    }

    handleClick(e) {
      if (!this.isPlaying || this.isModalOpen) return;
      if (this.panMoved) {
        this.panMoved = false;
        return;
      }

      // Click handling inside walkable mini interiors
      if (this.scene !== "town") {
        const rx = this.roomPlayer.x;
        const ry = this.roomPlayer.y;
        const b = this.buffer;
        const ox = Math.floor((b.width - this.roomW) / 2);
        const oy = Math.floor((b.height - this.roomH) / 2);
        const rect = this.canvas.getBoundingClientRect();
        const lx = ((e.clientX - rect.left) / rect.width) * b.width - ox;
        const ly = ((e.clientY - rect.top) / rect.height) * b.height - oy;
        if (ly >= this.roomH - 34 && Math.abs(lx - this.roomW / 2) < 42) {
          this.exitInterior();
        } else if (this.scene === "interior-events" && ly < 115) {
          if (this.callbacks.onOpenBuilding) this.callbacks.onOpenBuilding("events");
        } else if (this.scene === "interior-about" && ly < 140) {
          if (this.callbacks.onOpenBuilding) this.callbacks.onOpenBuilding("about");
        }
        return;
      }

      const p = this.screenToWorld(e.clientX, e.clientY);
      const hit = this.findTargetAt(p.x, p.y);
      if (!hit) return;
      if (hit.kind === "cat") {
        this.petCat();
      } else if (hit.kind === "bug") {
        this.squashBug(hit.target);
      } else if (hit.kind === "building") {
        if (hit.target.id === "about" || hit.target.id === "events") {
          this.enterInterior(hit.target.id);
        } else {
          this.jumpToBuilding(hit.target.id, true);
        }
      } else if (hit.kind === "npc") {
        if (this.callbacks.onTalkNpc) this.callbacks.onTalkNpc(hit.target);
      } else if (hit.kind === "interactable") {
        this.triggerInteractable(hit.target);
      }
    }

    triggerInteractable(it) {
      if (!it) return;
      if (it.kind === "boombox") {
        if (window.HackAudio) {
          this.boomboxOn = window.HackAudio.toggleBoombox();
        } else {
          this.boomboxOn = !this.boomboxOn;
        }
        this.spawnFloatText(it.x + 11, it.y - 12, this.boomboxOn ? "Lo-Fi ON ♪" : "Lo-Fi OFF", "#38BDF8");
        if (this.callbacks.onBoomboxToggle) this.callbacks.onBoomboxToggle(this.boomboxOn);
      } else if (it.kind === "wall") {
        if (this.callbacks.onOpenModal) this.callbacks.onOpenModal("wall");
      } else if (it.kind === "wardrobe") {
        if (this.callbacks.onOpenModal) this.callbacks.onOpenModal("wardrobe");
      } else if (it.kind === "terminal") {
        if (this.callbacks.onBadgeUnlock) this.callbacks.onBadgeUnlock("cli");
        if (this.callbacks.onOpenTerminal) this.callbacks.onOpenTerminal();
      } else if (it.kind === "chai") {
        if (this.callbacks.onBadgeUnlock) this.callbacks.onBadgeUnlock("caffeine");
        this.spawnFloatText(this.player.x, this.player.y - 26, "+10 Caffeine! ☕", "#FBBF24");
        for (let i = 0; i < 10; i++) {
          const ang = (Math.PI * 2 * i) / 10;
          this.particles.push({
            x: this.player.x,
            y: this.player.y - 12,
            vx: Math.cos(ang) * (20 + Math.random() * 18),
            vy: Math.sin(ang) * (14 + Math.random() * 14) - 18,
            life: 0.65,
            maxLife: 0.65,
            size: 2,
            color: i % 2 === 0 ? { r: 251, g: 191, b: 36 } : this.accentBright,
          });
        }
        if (window.HackAudio) window.HackAudio.playSuccess();
        if (this.callbacks.onChai) this.callbacks.onChai();
      }
    }

    spawnFloatText(x, y, text, color) {
      this.floatTexts.push({ x, y, text, color, life: 1.45, maxLife: 1.45 });
    }

    petCat() {
      this.cat.purrTimer = 1.6;
      this.cat.hearts.push({
        x: this.cat.x + (Math.random() - 0.5) * 6,
        y: this.cat.y - 10,
        vy: -18,
        life: 1.35,
        maxLife: 1.35,
      });
      this.spawnFloatText(this.cat.x, this.cat.y - 20, "Purr! ♥", "#FB7185");
      if (window.HackAudio) window.HackAudio.playBlip(740, 0.06, "sine", 0.04);
      if (this.callbacks.onBadgeUnlock) this.callbacks.onBadgeUnlock("cat");
    }

    interactNearest() {
      // Interior room interactions
      if (this.scene !== "town") {
        const rp = this.roomPlayer;
        if (rp.y > this.roomH - 46 && Math.abs(rp.x - this.roomW / 2) < 42) {
          this.exitInterior();
          return true;
        }
        if (this.scene === "interior-events") {
          if (Math.hypot(rp.x - 180, rp.y - 84) < 58 || Math.hypot(rp.x - 310, rp.y - 84) < 44) {
            if (this.callbacks.onOpenBuilding) this.callbacks.onOpenBuilding("events");
            return true;
          }
        } else if (this.scene === "interior-about") {
          if (Math.hypot(rp.x - 110, rp.y - 104) < 48 || Math.hypot(rp.x - 250, rp.y - 104) < 48 || rp.y < 105) {
            if (this.callbacks.onOpenBuilding) this.callbacks.onOpenBuilding("about");
            return true;
          }
        }
        return false;
      }

      // Check pettable cat near Chai Stall
      if (Math.hypot(this.player.x - this.cat.x, this.player.y - this.cat.y) < 32) {
        this.petCat();
        return true;
      }
      // Check nearby unsquashed bug
      for (const bug of this.bugs) {
        if (!bug.squashed && Math.hypot(this.player.x - bug.x, this.player.y - bug.y) < 30) {
          this.squashBug(bug);
          return true;
        }
      }
      if (this.nearbyNpc) {
        if (this.callbacks.onTalkNpc) this.callbacks.onTalkNpc(this.nearbyNpc);
        return true;
      }
      if (this.nearbyInteractable) {
        this.triggerInteractable(this.nearbyInteractable);
        return true;
      }
      if (this.nearbyBuilding) {
        if (this.nearbyBuilding.id === "about" || this.nearbyBuilding.id === "events") {
          this.enterInterior(this.nearbyBuilding.id);
          return true;
        }
        if (this.callbacks.onOpenBuilding) {
          this.callbacks.onOpenBuilding(this.nearbyBuilding.id);
          return true;
        }
      }
      return false;
    }

    centerOnPlaza() {
      this.scene = "town";
      this.player.x = 512;
      this.player.y = 468;
      this.player.facing = "up";
      this.panX = 0;
      this.panY = 0;
      this.spawnWarpRing(this.player.x, this.player.y);
      if (window.HackAudio) window.HackAudio.playWarp();
    }

    jumpToBuilding(buildingId, openModal = true, options = {}) {
      this.scene = "town";
      const b = this.buildings.find((item) => item.id === buildingId);
      if (!b) return;
      if (buildingId === "events" && this.callbacks.onBadgeUnlock) {
        this.callbacks.onBadgeUnlock("hacker");
      }

      this.player.x = b.warpPos.x;
      this.player.y = b.warpPos.y;
      this.player.facing = b.warpFacing || "up";
      this.player.vx = 0;
      this.player.vy = 0;
      this.panX = 0;
      this.panY = 0;
      this.spawnWarpRing(this.player.x, this.player.y);

      if (window.HackAudio) window.HackAudio.playWarp();

      if (openModal && this.callbacks.onOpenBuilding) {
        setTimeout(() => {
          this.callbacks.onOpenBuilding(b.id, options);
        }, 120);
      }
    }

    spawnWarpRing(x, y) {
      this.warpRings.push({ x, y, r: 4, maxR: 34, alpha: 1 });
      for (let i = 0; i < 14; i++) {
        const ang = (Math.PI * 2 * i) / 14;
        const spd = 28 + Math.random() * 28;
        this.particles.push({
          x,
          y: y - 4,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 10,
          life: 0.45 + Math.random() * 0.25,
          maxLife: 0.7,
          size: 2,
          color: this.accentBright,
        });
      }
    }

    spawnDust(x, y) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 6,
        y: y + 2,
        vx: (Math.random() - 0.5) * 14,
        vy: -8 - Math.random() * 10,
        life: 0.28,
        maxLife: 0.28,
        size: 2,
        color: this.theme === "dark" ? { r: 148, g: 163, b: 184 } : { r: 226, g: 232, b: 240 },
      });
    }

    rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
      return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
    }

    canMoveTo(cx, cy) {
      const hw = this.player.w / 2;
      const hh = this.player.h / 2;
      const px = cx - hw;
      const py = cy - hh;
      for (const c of this.colliders) {
        if (this.rectsOverlap(px, py, this.player.w, this.player.h, c.x, c.y, c.w, c.h)) {
          return false;
        }
      }
      return true;
    }

    getZoneName() {
      if (this.nearbyBuilding) return this.nearbyBuilding.label;
      const dx = this.player.x - this.fountain.x;
      const dy = this.player.y - this.fountain.y;
      if (Math.hypot(dx, dy) < 105) return "HC Plaza";
      if (this.player.x < 340 && this.player.y > 410) return "Dev Garden";
      if (this.player.y < 290 && this.player.x < 380) return "West Walk";
      if (this.player.y < 290 && this.player.x > 640) return "Arena District";
      if (this.player.y > 480 && this.player.x > 640) return "Comms Corner";
      if (this.player.y > 540) return "South Gate";
      return "Campus Lane";
    }

    update(dt) {
      this.time += dt;

      if (this.fadeAlpha > 0) this.fadeAlpha = Math.max(0, this.fadeAlpha - dt * 2.8);

      // Update floating boombox music notes
      if (this.boomboxOn) {
        this.noteTimer += dt;
        if (this.noteTimer > 0.42) {
          this.noteTimer = 0;
          this.musicNotes.push({
            x: 317 + (Math.random() - 0.5) * 14,
            y: 436,
            vx: (Math.random() - 0.5) * 10,
            vy: -20 - Math.random() * 8,
            glyph: Math.random() > 0.5 ? "♪" : "♫",
            life: 1.4,
            maxLife: 1.4,
          });
        }
      }
      for (let i = this.musicNotes.length - 1; i >= 0; i--) {
        const mn = this.musicNotes[i];
        mn.life -= dt;
        mn.x += mn.vx * dt;
        mn.y += mn.vy * dt;
        if (mn.life <= 0) this.musicNotes.splice(i, 1);
      }

      // Movement vector
      let ix = 0;
      let iy = 0;
      if (this.isPlaying && !this.isModalOpen) {
        if (this.keys.has("w") || this.keys.has("arrowup") || this.touchDirs.up) iy -= 1;
        if (this.keys.has("s") || this.keys.has("arrowdown") || this.touchDirs.down) iy += 1;
        if (this.keys.has("a") || this.keys.has("arrowleft") || this.touchDirs.left) ix -= 1;
        if (this.keys.has("d") || this.keys.has("arrowright") || this.touchDirs.right) ix += 1;
      }

      // Walk inside mini interior room when inside About HQ or Events!
      if (this.scene !== "town") {
        const rp = this.roomPlayer;
        if (ix !== 0 || iy !== 0) {
          const len = Math.hypot(ix, iy);
          rp.x = clamp(rp.x + (ix / len) * 112 * dt, 28, this.roomW - 28);
          rp.y = clamp(rp.y + (iy / len) * 112 * dt, 76, this.roomH - 18);
          rp.state = "WALK";
          rp.animTime += dt * 8;
          if (Math.abs(ix) > Math.abs(iy)) rp.facing = ix > 0 ? "right" : "left";
          else rp.facing = iy > 0 ? "down" : "up";
        } else {
          rp.state = "IDLE";
        }
        // Step right onto EXIT mat to leave smoothly!
        if (rp.y > this.roomH - 22 && Math.abs(rp.x - this.roomW / 2) < 34 && iy > 0) {
          this.exitInterior();
        }
        return;
      }

      if (ix !== 0 || iy !== 0) {
        // Gently ease camera back onto player when walking with keyboard/D-pad
        this.panX *= 0.86;
        this.panY *= 0.86;
        if (Math.abs(this.panX) < 0.5) this.panX = 0;
        if (Math.abs(this.panY) < 0.5) this.panY = 0;

        const len = Math.hypot(ix, iy);
        ix /= len;
        iy /= len;

        const speedBoost = this.partyTimer > 0 ? 1.55 : 1;
        this.player.vx = ix * this.player.speed * speedBoost;
        this.player.vy = iy * this.player.speed * speedBoost;
        this.player.state = "WALK";

        if (Math.abs(ix) > Math.abs(iy)) {
          this.player.facing = ix > 0 ? "right" : "left";
        } else {
          this.player.facing = iy > 0 ? "down" : "up";
        }

        // Axis-separated movement for silky wall sliding
        const nx = this.player.x + this.player.vx * dt;
        if (this.canMoveTo(nx, this.player.y)) this.player.x = nx;

        const ny = this.player.y + this.player.vy * dt;
        if (this.canMoveTo(this.player.x, ny)) this.player.y = ny;

        this.player.animTime += dt * 8.5;
        this.player.stepAccum += dt;
        if (this.player.stepAccum > 0.20) {
          this.player.stepAccum = 0;
          this.spawnDust(this.player.x, this.player.y + 4);
          // Binary glowing footprint trail behind the player!
          this.footprints.push({
            x: this.player.x + (Math.random() - 0.5) * 6,
            y: this.player.y + 4,
            bit: Math.random() > 0.5 ? "1" : "0",
            life: 1.15,
            maxLife: 1.15,
          });
          if (this.footprints.length > 40) this.footprints.shift();
          if (window.HackAudio) window.HackAudio.playStep();
        }
      } else {
        this.player.vx = 0;
        this.player.vy = 0;
        this.player.state = "IDLE";
        this.player.animTime = 0;
        this.player.stepAccum = 0.2;
      }

      // Auto-squash hidden bugs on walk-over!
      if (this.isPlaying && !this.isModalOpen) {
        for (const bug of this.bugs) {
          if (!bug.squashed && Math.hypot(this.player.x - bug.x, this.player.y - bug.y) < 18) {
            this.squashBug(bug);
          }
        }
      }

      // Party Mode timer
      if (this.partyTimer > 0) {
        this.partyTimer = Math.max(0, this.partyTimer - dt);
      }

      // Floating plaza code particles ({ }, ;, </>)
      for (const cp of this.codeParticles) {
        cp.x += (cp.vx + Math.sin(this.time * 1.4 + cp.phase) * 5) * dt;
        cp.y += cp.vy * dt;
        if (cp.y < 230) {
          cp.y = 540;
          cp.x = 340 + Math.random() * 344;
        }
      }

      // Rain streaks & ground splash ripples
      if (this.weather === "rain") {
        const bw = this.buffer.width;
        const bh = this.buffer.height;
        for (const d of this.rainDrops) {
          d.x -= d.spd * 0.24 * dt;
          d.y += d.spd * dt;
          if (d.y > bh + 10 || d.x < -20) {
            if (Math.random() > 0.65 && this.splashes.length < 28) {
              this.splashes.push({
                x: Math.random() * bw,
                y: Math.random() * bh,
                r: 1,
                life: 0.28,
                maxLife: 0.28,
              });
            }
            d.x = Math.random() * (bw + 80);
            d.y = -12;
          }
        }
      }
      for (let i = this.splashes.length - 1; i >= 0; i--) {
        const sp = this.splashes[i];
        sp.life -= dt;
        sp.r += 18 * dt;
        if (sp.life <= 0) this.splashes.splice(i, 1);
      }

      // Confetti burst physics
      for (let i = this.confetti.length - 1; i >= 0; i--) {
        const cf = this.confetti[i];
        cf.life -= dt;
        cf.x += (cf.vx + Math.sin(this.time * 6 + cf.rot) * 18) * dt;
        cf.y += cf.vy * dt;
        cf.vx *= 0.985;
        if (cf.life <= 0 || cf.y > this.buffer.height + 24) {
          this.confetti.splice(i, 1);
        }
      }

      // Blink timer
      this.player.blinkTimer -= dt;
      if (this.player.blinkTimer <= 0) {
        this.player.blinking = !this.player.blinking;
        this.player.blinkTimer = this.player.blinking ? 0.14 : 2.6 + Math.random() * 2.2;
      }

      // Detect nearest Core NPC / Interactable / Building interaction trigger
      let foundNpc = null;
      for (const npc of this.coreNpcs) {
        const t = npc.trigger;
        if (this.player.x >= t.x && this.player.x <= t.x + t.w && this.player.y >= t.y && this.player.y <= t.y + t.h) {
          foundNpc = npc;
          break;
        }
      }
      this.nearbyNpc = foundNpc;

      let foundIt = null;
      if (!foundNpc) {
        for (const it of this.interactables) {
          const t = it.trigger;
          if (this.player.x >= t.x && this.player.x <= t.x + t.w && this.player.y >= t.y && this.player.y <= t.y + t.h) {
            foundIt = it;
            break;
          }
        }
      }
      this.nearbyInteractable = foundIt;

      let found = null;
      let bestDist = Infinity;
      if (!foundNpc && !foundIt) {
        for (const b of this.buildings) {
          const t = b.trigger;
          if (
            this.player.x >= t.x &&
            this.player.x <= t.x + t.w &&
            this.player.y >= t.y &&
            this.player.y <= t.y + t.h
          ) {
            const d = Math.hypot(this.player.x - b.door.x, this.player.y - b.door.y);
            if (d < bestDist) {
              bestDist = d;
              found = b;
            }
          }
        }
      }
      this.nearbyBuilding = found;

      const activeTarget = foundNpc || foundIt || found;
      const nearbyId = activeTarget ? activeTarget.id : null;
      if (nearbyId !== this.lastNearbyId) {
        this.lastNearbyId = nearbyId;
        if (this.callbacks.onNearbyChange) {
          this.callbacks.onNearbyChange(activeTarget);
        }
      }

      // Update camera (gently orbit plaza on start screen, follow player + freehand pan in game)
      let targetX = this.player.x + this.panX;
      let targetY = this.player.y - 12 + this.panY;
      if (!this.isPlaying) {
        targetX = 512 + Math.sin(this.time * 0.28) * 34;
        targetY = 368 + Math.cos(this.time * 0.22) * 18;
      }

      const bw = this.buffer.width;
      const bh = this.buffer.height;
      if (bw < WORLD_W) {
        targetX = clamp(targetX, bw / 2, WORLD_W - bw / 2);
      } else {
        targetX = WORLD_W / 2;
      }
      if (bh < WORLD_H) {
        targetY = clamp(targetY, bh / 2, WORLD_H - bh / 2);
      } else {
        targetY = WORLD_H / 2;
      }

      const smooth = 1 - Math.exp(-8.5 * dt);
      this.camX += (targetX - this.camX) * smooth;
      this.camY += (targetY - this.camY) * smooth;

      // Update NPC builders
      for (const npc of this.npcs) {
        if (npc.wait > 0) {
          npc.wait -= dt;
          npc.anim = 0;
        } else {
          const dx = npc.tx - npc.x;
          const dy = npc.ty - npc.y;
          const d = Math.hypot(dx, dy);
          if (d < 2) {
            npc.wait = 1.6 + Math.random() * 2.6;
            npc.tx = npc.base.x + (Math.random() - 0.5) * 2 * npc.rangeX;
            npc.ty = npc.base.y + (Math.random() - 0.5) * 2 * npc.rangeY;
          } else {
            const spd = npc.speed || 22;
            npc.x += (dx / d) * spd * dt;
            npc.y += (dy / d) * spd * dt;
            npc.anim += dt * (spd * 0.24);
            if (Math.abs(dx) > Math.abs(dy)) npc.facing = dx > 0 ? "right" : "left";
            else npc.facing = dy > 0 ? "down" : "up";
          }
        }
      }

      // Ambient fireflies / sunlit petals
      for (const p of this.ambient) {
        p.x += (p.vx + Math.sin(this.time + p.phase) * 8) * dt;
        p.y += (p.vy + Math.cos(this.time * 0.9 + p.phase) * 5) * dt;
        if (p.x < 40) p.x = WORLD_W - 40;
        if (p.x > WORLD_W - 40) p.x = 40;
        if (p.y < 40) p.y = WORLD_H - 40;
        if (p.y > WORLD_H - 40) p.y = 40;
      }

      // Clouds (light mode)
      for (const c of this.clouds) {
        c.x += c.s * dt;
        if (c.x > WORLD_W + 120) c.x = -c.w - 60;
      }

      // Particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.92;
        pt.vy *= 0.92;
      }

      // Warp rings
      for (let i = this.warpRings.length - 1; i >= 0; i--) {
        const wr = this.warpRings[i];
        wr.r += 92 * dt;
        wr.alpha = Math.max(0, 1 - wr.r / wr.maxR);
        if (wr.r >= wr.maxR) this.warpRings.splice(i, 1);
      }

      // Binary footprints fade
      for (let i = this.footprints.length - 1; i >= 0; i--) {
        this.footprints[i].life -= dt;
        if (this.footprints[i].life <= 0) this.footprints.splice(i, 1);
      }

      // Floating feedback texts (+10 Caffeine!)
      for (let i = this.floatTexts.length - 1; i >= 0; i--) {
        const ft = this.floatTexts[i];
        ft.life -= dt;
        ft.y -= 24 * dt;
        if (ft.life <= 0) this.floatTexts.splice(i, 1);
      }

      // Update cat purr & floating hearts
      if (this.cat.purrTimer > 0) this.cat.purrTimer = Math.max(0, this.cat.purrTimer - dt);
      for (let i = this.cat.hearts.length - 1; i >= 0; i--) {
        const ht = this.cat.hearts[i];
        ht.life -= dt;
        ht.y += ht.vy * dt;
        if (ht.life <= 0) this.cat.hearts.splice(i, 1);
      }

      // Occasional Flying HC Drone across the town sky (every 12–15s)
      if (!this.drone.active) {
        this.drone.cooldown -= dt;
        if (this.drone.cooldown <= 0) {
          this.drone.active = true;
          const goRight = Math.random() > 0.35;
          this.drone.x = goRight ? -36 : WORLD_W + 36;
          this.drone.vx = goRight ? 68 : -68;
          this.drone.y = 190 + Math.random() * 290;
        }
      } else {
        this.drone.x += this.drone.vx * dt;
        if (this.drone.x < -60 || this.drone.x > WORLD_W + 60) {
          this.drone.active = false;
          this.drone.cooldown = 12 + Math.random() * 3;
        }
      }

      // Warm rising steam (Chai Stall always, plus Fountain & vents in Night Mode!)
      this.steamTimer += dt;
      if (this.steamTimer > 0.24) {
        this.steamTimer = 0;
        // Chai stall steam
        this.steamPuffs.push({
          x: 268 + (Math.random() - 0.5) * 18,
          y: 432,
          vy: -14 - Math.random() * 8,
          vx: (Math.random() - 0.5) * 6,
          life: 1.5,
          maxLife: 1.5,
          size: 3,
        });
        if (this.theme === "dark") {
          // Warm fountain mist / steam in Night Hackathon Mode
          this.steamPuffs.push({
            x: this.fountain.x + (Math.random() - 0.5) * 28,
            y: this.fountain.y - 8,
            vy: -12 - Math.random() * 6,
            vx: (Math.random() - 0.5) * 5,
            life: 1.7,
            maxLife: 1.7,
            size: 4,
          });
        }
      }
      for (let i = this.steamPuffs.length - 1; i >= 0; i--) {
        const sm = this.steamPuffs[i];
        sm.life -= dt;
        sm.x += (sm.vx + Math.sin(this.time * 2.4 + i) * 3) * dt;
        sm.y += sm.vy * dt;
        if (sm.life <= 0) this.steamPuffs.splice(i, 1);
      }
    }

    /* ===================== RENDERING ===================== */

    getPalette() {
      if (this.theme === "light") {
        const waterTint = mixRgb(this.accentRgb, { r: 34, g: 211, b: 238 }, 0.45);
        const waterDeep = mixRgb(this.accentRgb, { r: 14, g: 165, b: 233 }, 0.4);
        return {
          sky: "#BCE3FF",
          grassA: "#3FAE5D",
          grassB: "#349B51",
          grassTuft: "#23793B",
          road: "#F5ECDA",
          roadBorder: "#CBB898",
          roadCenter: rgba(this.accentRgb, 0.62),
          plaza: "#FAF5E9",
          plazaAlt: "#EEE4CE",
          plazaRim: "#BFA988",
          hedge: "#246B3C",
          hedgeTop: "#3EB05D",
          waterA: rgbStr(waterTint),
          waterB: rgbStr(waterDeep),
          shadow: "rgba(22, 42, 62, 0.22)",
          wallDark: "#CBD5E1",
          wallMid: "#EAE7FA",
          wallLight: "#FFFFFF",
          roofDark: "#2E3254",
          roofMid: "#444975",
          windowOff: "#5B6B8C",
          windowOn: "#FEF08A",
          text: "#0F172A",
          treeDark: "#1E6E3B",
          treeMid: "#2FA353",
          treeLight: "#5EE07E",
          trunk: "#7C4A2D",
          bench: "#A8693A",
          benchEdge: "#6B4226",
          isDark: false,
        };
      }
      const darkWaterTint = mixRgb(this.accentRgb, { r: 6, g: 112, b: 148 }, 0.5);
      const darkWaterGlow = mixRgb(this.accentRgb, { r: 34, g: 211, b: 238 }, 0.36);
      return {
        sky: "#0B0A1F",
        grassA: "#121C35",
        grassB: "#0E162B",
        grassTuft: "#1E335A",
        road: "#1C1F3E",
        roadBorder: "#323764",
        roadCenter: rgba(this.accentRgb, 0.92),
        plaza: "#23254A",
        plazaAlt: "#1D1F40",
        plazaRim: "#3B3E72",
        hedge: "#12243B",
        hedgeTop: "#1F3B5F",
        waterA: rgbStr(darkWaterTint),
        waterB: rgbStr(darkWaterGlow),
        shadow: "rgba(5, 4, 18, 0.48)",
        wallDark: "#1F1F44",
        wallMid: "#2D2D5E",
        wallLight: "#434385",
        roofDark: "#13122C",
        roofMid: "#25244F",
        windowOff: "#191B3A",
        windowOn: "#FDE047",
        text: "#F8FAFC",
        treeDark: "#10324B",
        treeMid: "#194C6A",
        treeLight: "#27779B",
        trunk: "#4A2E2B",
        bench: "#6B4433",
        benchEdge: "#3B241A",
        isDark: true,
      };
    }

    draw() {
      const ctx = this.bctx;
      const P = this.getPalette();
      const bw = this.buffer.width;
      const bh = this.buffer.height;
      const ox = Math.round(this.camX - bw / 2);
      const oy = Math.round(this.camY - bh / 2);

      // Render cozy walkable mini-interior room when inside About HQ or Events!
      if (this.scene !== "town") {
        this.drawInterior(ctx, P, bw, bh);
        if (this.fadeAlpha > 0) {
          ctx.fillStyle = `rgba(7, 9, 20, ${this.fadeAlpha})`;
          ctx.fillRect(0, 0, bw, bh);
        }
        this.ctx.imageSmoothingEnabled = false;
        this.ctx.drawImage(this.buffer, 0, 0, bw, bh, 0, 0, this.viewW, this.viewH);
        return;
      }

      // Clear background
      ctx.fillStyle = P.sky;
      ctx.fillRect(0, 0, bw, bh);

      ctx.save();
      ctx.translate(-ox, -oy);

      // 1. Textured Pixel Grass & Warm Dirt Patches under trees
      this.drawGround(ctx, P, ox, oy, bw, bh);

      // 1b. Decorative Pixel Pond / Stream Corner (NW)
      this.drawPond(ctx, P);

      // 2. Cobblestone Town Roads, Raised Curbs, Crosswalks, & Center Plaza
      this.drawPathways(ctx, P);

      // 3. Lush Town Perimeter (Wooden/Iron Fence, Bushes & Borders)
      this.drawPerimeter(ctx, P);

      // 4. Doorway Warm Light Pools & Interaction Rings
      this.drawDoorPads(ctx, P);

      // 5. Binary Footprint Trails (fade out smoothly behind the player)
      ctx.font = 'bold 6px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const fp of this.footprints) {
        const a = clamp(fp.life / fp.maxLife, 0, 1);
        ctx.fillStyle = rgba(this.accentBright, a * (P.isDark ? 0.65 : 0.45));
        ctx.fillRect(Math.round(fp.x - 1), Math.round(fp.y + 1), 2, 2);
        ctx.fillStyle = rgba(this.accentRgb, a * (P.isDark ? 0.85 : 0.62));
        ctx.fillText(fp.bit, Math.round(fp.x), Math.round(fp.y - 3));
      }

      // 5b. Warp rings
      for (const wr of this.warpRings) {
        ctx.strokeStyle = rgba(this.accentBright, wr.alpha);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(wr.x, wr.y, wr.r, wr.r * 0.58, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 6. Y-Sorted World Entities (Buildings, Fountain, Trees, Benches, Lamps, NPCs, Player)
      const renderList = [];

      // Buildings
      for (const b of this.buildings) {
        renderList.push({
          y: b.y + b.h,
          draw: () => this.drawBuilding(ctx, P, b),
        });
      }

      // Fountain
      renderList.push({
        y: this.fountain.y + 24,
        draw: () => this.drawFountain(ctx, P),
      });

      // Vending Kiosk
      renderList.push({
        y: this.vendingKiosk.y + this.vendingKiosk.h,
        draw: () => this.drawVendingKiosk(ctx, P),
      });

      // Plaza Stone Planter Beds framing the central HC fountain
      const planters = [
        { x: 448, y: 344 }, { x: 558, y: 344 },
        { x: 448, y: 432 }, { x: 558, y: 432 },
      ];
      for (const pl of planters) {
        renderList.push({
          y: pl.y + 10,
          draw: () => this.drawPlanter(ctx, P, pl.x, pl.y),
        });
      }

      // Cozy Café Tables & Umbrellas beside the Chai Stall
      for (const ct of this.cafeTables) {
        renderList.push({
          y: ct.y + 10,
          draw: () => this.drawCafeTable(ctx, P, ct),
        });
      }

      // Pettable Town Cat near Chai Stall
      renderList.push({
        y: this.cat.y + 4,
        draw: () => this.drawCat(ctx, P),
      });

      // Storytelling Micro-Props around About HQ, Events, Partners Hall & Contact Desk
      renderList.push({ y: 266, draw: () => this.drawAboutProps(ctx, P) });
      renderList.push({ y: 346, draw: () => this.drawEventsProps(ctx, P) });
      renderList.push({ y: 582, draw: () => this.drawContactProps(ctx, P) });

      // Lush Berry Bushes
      for (const bs of this.bushes) {
        renderList.push({
          y: bs.y + 6,
          draw: () => this.drawBush(ctx, P, bs),
        });
      }

      // Trees
      for (const t of this.trees) {
        renderList.push({
          y: t.y + 8,
          draw: () => this.drawTree(ctx, P, t),
        });
      }

      // Benches
      for (const bn of this.benches) {
        renderList.push({
          y: bn.y + 10,
          draw: () => this.drawBench(ctx, P, bn),
        });
      }

      // Server Lamps
      for (const lm of this.serverLamps) {
        renderList.push({
          y: lm.y + 4,
          draw: () => this.drawServerLamp(ctx, P, lm),
        });
      }

      // Interactive Booths & Easter Eggs
      for (const it of this.interactables) {
        renderList.push({
          y: it.y + it.h,
          draw: () => this.drawInteractable(ctx, P, it),
        });
      }

      // Core Team NPCs (Ishika & Ritam near About HQ)
      for (const npc of this.coreNpcs) {
        renderList.push({
          y: npc.y + 4,
          draw: () => this.drawCoreNpc(ctx, P, npc),
        });
      }

      // Ambient NPCs
      for (const npc of this.npcs) {
        renderList.push({
          y: npc.y + 4,
          draw: () => this.drawNpc(ctx, P, npc),
        });
      }

      // Player
      renderList.push({
        y: this.player.y + 5,
        draw: () => this.drawPlayer(ctx, P),
      });

      renderList.sort((a, b) => a.y - b.y);
      for (const item of renderList) item.draw();

      // 6b. Overhead Central Plaza Live Status Ticker Billboard (non-blocking gantry!)
      this.drawLiveBillboard(ctx, P);

      // 6c. Rising Steam Puffs (Chai Stall & Night Fountain)
      for (const sm of this.steamPuffs) {
        const a = clamp(sm.life / sm.maxLife, 0, 1) * (P.isDark ? 0.34 : 0.44);
        ctx.fillStyle = `rgba(241, 245, 249, ${a})`;
        ctx.fillRect(Math.round(sm.x), Math.round(sm.y), sm.size, sm.size);
      }

      // 7. Floating Hologram Code Signs
      this.drawHoloSigns(ctx, P);

      // 8. Transient Dust / Warp Particles
      for (const pt of this.particles) {
        const a = clamp(pt.life / pt.maxLife, 0, 1);
        ctx.fillStyle = rgba(pt.color, a);
        ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
      }

      // 8b. Floating Easter Egg Texts (+10 Caffeine!)
      ctx.font = 'bold 8px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const ft of this.floatTexts) {
        const a = clamp(ft.life / ft.maxLife, 0, 1);
        ctx.globalAlpha = a;
        ctx.fillStyle = "rgba(7, 9, 20, 0.85)";
        ctx.fillText(ft.text, Math.round(ft.x) + 1, Math.round(ft.y) + 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
      }
      ctx.globalAlpha = 1;

      // 9. Ambient Fireflies (Dark) or Drifting Petals (Light)
      this.drawAmbientParticles(ctx, P);

      // 9b. Subtle floating { }, ;, </> code particles around the plaza
      ctx.font = 'bold 7px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const cp of this.codeParticles) {
        const a = (P.isDark ? 0.34 : 0.26) + Math.sin(this.time * 2 + cp.phase) * 0.14;
        ctx.fillStyle = rgba(this.accentBright, clamp(a, 0.08, 0.55));
        ctx.fillText(cp.glyph, Math.round(cp.x), Math.round(cp.y));
      }

      // 9c. Rain puddle neon reflections on the streets
      if (this.weather === "rain") {
        for (const pd of this.puddles) {
          const glow = 0.24 + 0.14 * Math.sin(this.time * 4 + pd.x);
          ctx.fillStyle = P.isDark ? "rgba(15, 23, 42, 0.55)" : "rgba(148, 197, 240, 0.45)";
          ctx.beginPath();
          ctx.ellipse(pd.x, pd.y, pd.rx, pd.ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = rgba(this.accentBright, glow);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(pd.x, pd.y, pd.rx * 0.72, pd.ry * 0.6, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // 9d. Hidden glowing Bug Hunt sprites
      for (const bug of this.bugs) {
        if (bug.squashed) continue;
        const bob = Math.sin(this.time * 6 + bug.phase) * 2;
        const bx = Math.round(bug.x);
        const by = Math.round(bug.y + bob);
        // Glowing neon ring aura
        const ga = 0.35 + 0.3 * Math.sin(this.time * 5 + bug.phase);
        ctx.fillStyle = `rgba(74, 222, 128, ${ga})`;
        ctx.beginPath();
        ctx.arc(bx, by, 7, 0, Math.PI * 2);
        ctx.fill();
        // Tiny pixel bug body + legs + antennae
        ctx.fillStyle = "#10B981";
        ctx.fillRect(bx - 3, by - 2, 6, 5);
        ctx.fillStyle = "#D9F99D";
        ctx.fillRect(bx - 2, by - 1, 2, 2);
        ctx.fillStyle = "#064E3B";
        ctx.fillRect(bx - 5, by - 1, 2, 1);
        ctx.fillRect(bx + 3, by - 1, 2, 1);
        ctx.fillRect(bx - 5, by + 2, 2, 1);
        ctx.fillRect(bx + 3, by + 2, 2, 1);
        ctx.fillRect(bx - 2, by - 4, 1, 2);
        ctx.fillRect(bx + 1, by - 4, 1, 2);
      }

      // 10. Drifting Soft Cloud Shadows in Daylight Mode
      if (!P.isDark) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
        for (const c of this.clouds) {
          ctx.beginPath();
          ctx.ellipse(c.x + c.w / 2, c.y + c.h / 2, c.w / 2, c.h / 2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 11. Occasional Flying HC Drone cruising across the sky with ground shadow!
      if (this.drone.active) {
        this.drawDrone(ctx, P);
      }

      // 12. Floating boombox music notes ♪
      ctx.font = 'bold 9px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      for (const mn of this.musicNotes) {
        ctx.globalAlpha = clamp(mn.life / mn.maxLife, 0, 1);
        ctx.fillStyle = rgbStr(this.accentBright);
        ctx.fillText(mn.glyph, Math.round(mn.x), Math.round(mn.y));
      }
      ctx.globalAlpha = 1;

      // 13. Floating Pixel Prompt above active cat / NPC / Booth / Building
      if (this.isPlaying && !this.isModalOpen) {
        if (Math.hypot(this.player.x - this.cat.x, this.player.y - this.cat.y) < 32) {
          this.drawPromptAt(ctx, P, this.cat.x, this.cat.y - 24, "Pet Cat ♥");
        } else if (this.nearbyNpc) {
          this.drawPromptAt(ctx, P, this.nearbyNpc.x, this.nearbyNpc.y - 38, this.nearbyNpc.prompt);
        } else if (this.nearbyInteractable) {
          this.drawPromptAt(ctx, P, this.nearbyInteractable.x + this.nearbyInteractable.w / 2, this.nearbyInteractable.y - 22, this.nearbyInteractable.prompt);
        } else if (this.nearbyBuilding) {
          this.drawPromptBubble(ctx, P, this.nearbyBuilding);
        }
      }

      ctx.restore();

      // Screen-space Weather: Diagonal Pixel Rain & Splash Ripples
      if (this.weather === "rain") {
        ctx.strokeStyle = P.isDark ? "rgba(186, 230, 253, 0.38)" : "rgba(59, 130, 246, 0.32)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const d of this.rainDrops) {
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - d.len * 0.24, d.y + d.len);
        }
        ctx.stroke();

        for (const sp of this.splashes) {
          const a = clamp(sp.life / sp.maxLife, 0, 1) * 0.45;
          ctx.strokeStyle = P.isDark ? rgba(this.accentBright, a) : `rgba(59, 130, 246, ${a})`;
          ctx.beginPath();
          ctx.ellipse(sp.x, sp.y, sp.r, sp.r * 0.45, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Screen-space Confetti Burst (Bug Hunt 3/3 or Konami Party Mode!)
      for (const cf of this.confetti) {
        ctx.globalAlpha = clamp(cf.life / 1.2, 0, 1);
        ctx.fillStyle = cf.color;
        ctx.fillRect(Math.round(cf.x), Math.round(cf.y), cf.size, cf.size);
      }
      ctx.globalAlpha = 1;

      // Blit offscreen pixel buffer onto display canvas with crisp nearest-neighbor scaling
      this.ctx.imageSmoothingEnabled = false;
      this.ctx.drawImage(this.buffer, 0, 0, bw, bh, 0, 0, this.viewW, this.viewH);

      // Update minimap
      this.drawMinimap(P);
    }

    drawGround(ctx, P, ox, oy, bw, bh) {
      // Rich base lawn fill (no flat checkerboard!)
      ctx.fillStyle = P.grassA;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      // Soft organic grass patches, tall grass tufts, pebbles, & tiny wildflowers
      const startX = Math.max(0, Math.floor(ox / TILE) * TILE);
      const startY = Math.max(0, Math.floor(oy / TILE) * TILE);
      const endX = Math.min(WORLD_W, ox + bw + TILE);
      const endY = Math.min(WORLD_H, oy + bh + TILE);

      const grassAlt2 = P.isDark ? "#182442" : "#55C96F";
      const pebbleCol = P.isDark ? "#334155" : "#A8A29E";
      const flowerColors = P.isDark
        ? [rgba(this.accentBright, 0.72), "#EC4899", "#FACC15", "#38BDF8"]
        : ["#EC4899", "#FACC15", "#38BDF8", "#FFFFFF"];

      for (let y = startY; y < endY; y += TILE) {
        for (let x = startX; x < endX; x += TILE) {
          const h = Math.abs(((x * 73856093) ^ (y * 19349663) ^ ((x + y) * 83492791)) & 63);
          if (h < 18) {
            ctx.fillStyle = P.grassB;
            ctx.fillRect(x, y, TILE - 2, TILE - 2);
            ctx.fillRect(x + 2, y + 3, TILE, TILE - 4);
          } else if (h >= 18 && h < 27) {
            ctx.fillStyle = grassAlt2;
            ctx.fillRect(x + 2, y + 2, 10, 8);
            ctx.fillRect(x + 5, y + 6, 8, 6);
          }

          if (h === 4 || h === 29 || h === 47) {
            // Tall pixel grass tuft
            ctx.fillStyle = P.grassTuft;
            ctx.fillRect(x + 4, y + 8, 2, 4);
            ctx.fillRect(x + 7, y + 6, 2, 6);
            ctx.fillRect(x + 10, y + 9, 2, 3);
          } else if (h === 12 || h === 38) {
            // Tiny grey pebbles
            ctx.fillStyle = pebbleCol;
            ctx.fillRect(x + 6, y + 9, 3, 2);
            ctx.fillRect(x + 10, y + 11, 2, 2);
          } else if (h === 21 || h === 53 || (h === 33 && !P.isDark)) {
            // Tiny wildflowers
            const fc = flowerColors[h % flowerColors.length];
            ctx.fillStyle = P.grassTuft;
            ctx.fillRect(x + 8, y + 10, 1, 3);
            ctx.fillStyle = fc;
            ctx.fillRect(x + 7, y + 8, 3, 3);
            ctx.fillStyle = "#FDE047";
            ctx.fillRect(x + 8, y + 9, 1, 1);
          }
        }
      }

      // Warm pixel dirt patches underneath every tree cluster for natural grounding
      const dirtOuter = P.isDark ? "rgba(42, 33, 34, 0.42)" : "rgba(180, 138, 92, 0.36)";
      const dirtInner = P.isDark ? "rgba(56, 42, 38, 0.45)" : "rgba(160, 118, 76, 0.34)";
      for (const t of this.trees) {
        const s = t.s || 1;
        ctx.fillStyle = dirtOuter;
        ctx.beginPath();
        ctx.ellipse(t.x, t.y + 8, 16 * s, 8.5 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = dirtInner;
        ctx.beginPath();
        ctx.ellipse(t.x, t.y + 8, 10 * s, 5.5 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawPond(ctx, P) {
      const { x, y, rx, ry } = this.pond;
      // Stone shoreline bank
      ctx.fillStyle = P.isDark ? "#2D3B55" : "#B8B09E";
      ctx.beginPath();
      ctx.ellipse(x, y + 2, rx + 7, ry + 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Sand/pebble rim
      ctx.fillStyle = P.isDark ? "#3B4A66" : "#DFD3B8";
      ctx.beginPath();
      ctx.ellipse(x, y + 1, rx + 3, ry + 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Animated pixel water
      ctx.fillStyle = P.isDark ? "#0C3A5E" : "#38BDF8";
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = P.isDark ? "#0E527F" : "#7DD3FC";
      ctx.beginPath();
      ctx.ellipse(x - 6, y - 2, rx * 0.65, ry * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();

      // Curved stepping-stone path linking Partners Hall walkway up to the pond!
      const stones = [
        [192, 206], [184, 194], [176, 182], [170, 170], [164, 158], [160, 146],
      ];
      for (const [sx, sy] of stones) {
        ctx.fillStyle = P.isDark ? "rgba(0,0,0,0.32)" : "rgba(15,23,42,0.14)";
        ctx.beginPath();
        ctx.ellipse(sx + 1, sy + 2, 7, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = P.isDark ? "#475569" : "#E7DFCE";
        ctx.beginPath();
        ctx.ellipse(sx, sy, 7, 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Shimmering water ripples & Night-Mode neon accent reflection
      const rOff = (this.time * 10) % 16;
      ctx.strokeStyle = P.isDark ? rgba(this.accentBright, 0.45) : "rgba(255, 255, 255, 0.62)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(x - 10, y - 3, 6 + rOff * 0.6, 2.5 + rOff * 0.25, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 2 tiny animated bright-orange koi fish swimming in smooth arcs!
      for (let k = 0; k < 2; k++) {
        const t = this.time * (0.9 + k * 0.22) + k * Math.PI;
        const kx = x + Math.cos(t) * (20 - k * 5);
        const ky = y + Math.sin(t * 1.15) * (9 - k * 2);
        ctx.fillStyle = k === 0 ? "#F97316" : "#FB923C";
        ctx.fillRect(Math.round(kx - 2), Math.round(ky - 1), 5, 3);
        ctx.fillStyle = "#FEF3C7";
        ctx.fillRect(Math.round(kx), Math.round(ky - 1), 2, 2);
        // Tiny trailing ripple
        ctx.strokeStyle = "rgba(255,255,255,0.35)";
        ctx.beginPath();
        ctx.arc(Math.round(kx), Math.round(ky), 4 + Math.sin(this.time * 5 + k) * 1.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Floating lily pads + pink blossom
      const pads = [[x + 14, y - 4], [x + 24, y + 6], [x - 22, y + 7]];
      for (const [lx, ly] of pads) {
        ctx.fillStyle = P.isDark ? "#15803D" : "#22C55E";
        ctx.beginPath();
        ctx.arc(lx, ly, 4.5, 0.3, Math.PI * 2 - 0.3);
        ctx.lineTo(lx, ly);
        ctx.fill();
      }
      ctx.fillStyle = "#F472B6";
      ctx.fillRect(x + 13, y - 6, 3, 3);
      ctx.fillStyle = "#FEF08A";
      ctx.fillRect(x + 14, y - 5, 1, 1);

      // Cattails / reeds by the bank
      ctx.fillStyle = P.isDark ? "#1E4D3B" : "#15803D";
      ctx.fillRect(x - rx + 2, y - 10, 2, 12);
      ctx.fillRect(x - rx + 7, y - 14, 2, 14);
      ctx.fillStyle = "#78350F";
      ctx.fillRect(x - rx + 1, y - 12, 4, 4);
      ctx.fillRect(x - rx + 6, y - 16, 4, 4);
    }

    drawRoadRect(ctx, P, x, y, w, h, traceAxis) {
      // Raised 3D cobblestone curb border
      ctx.fillStyle = P.isDark ? "#0A0F1F" : "#9A8F7D";
      ctx.fillRect(x - 5, y - 4, w + 10, h + 10);
      ctx.fillStyle = P.isDark ? "#324066" : "#D6CEC0";
      ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
      ctx.fillStyle = P.roadBorder;
      ctx.fillRect(x - 2, y - 2, w + 4, h + 4);

      // Street base
      ctx.fillStyle = P.road;
      ctx.fillRect(x, y, w, h);

      // Staggered cobblestone brick pavers
      const stoneA = P.isDark ? "rgba(255,255,255,0.045)" : "rgba(255,255,255,0.34)";
      const stoneB = P.isDark ? "rgba(0,0,0,0.22)" : "rgba(120,104,84,0.12)";
      const bw = 12;
      const bh = 8;
      for (let ry = y + 2; ry < y + h - 3; ry += bh) {
        const rowOff = (Math.floor((ry - y) / bh) % 2) * 6;
        for (let rx = x + 2 - rowOff; rx < x + w - 4; rx += bw) {
          const sx = Math.max(x + 1, rx);
          const sw = Math.min(x + w - 1, rx + bw - 2) - sx;
          if (sw <= 2) continue;
          ctx.fillStyle = stoneB;
          ctx.fillRect(sx, ry + bh - 3, sw, 1);
          ctx.fillStyle = stoneA;
          ctx.fillRect(sx, ry, sw, 1);
        }
      }

      // Subtle neon accent edge strips along cobblestone curbs
      ctx.fillStyle = rgba(this.accentBright, P.isDark ? 0.52 : 0.28);
      if (traceAxis === "h") {
        ctx.fillRect(x, y, w, 1);
        ctx.fillRect(x, y + h - 1, w, 1);
      } else if (traceAxis === "v") {
        ctx.fillRect(x, y, 1, h);
        ctx.fillRect(x + w - 1, y, 1, h);
      }

      // Subtle glowing PCB accent center line
      const pulse = 0.55 + Math.sin(this.time * 2.8) * 0.25;
      ctx.fillStyle = rgba(this.accentRgb, P.isDark ? pulse : 0.42);
      if (traceAxis === "h") {
        const my = y + Math.floor(h / 2) - 1;
        ctx.fillRect(x, my, w, 2);
        const sparkX = x + ((this.time * 58) % w);
        ctx.fillStyle = P.isDark ? rgbStr(this.accentBright) : rgba(this.accentRgb, 0.9);
        ctx.fillRect(Math.round(sparkX), my - 1, 8, 4);
      } else if (traceAxis === "v") {
        const mx = x + Math.floor(w / 2) - 1;
        ctx.fillRect(mx, y, 2, h);
        const sparkY = y + ((this.time * 58) % h);
        ctx.fillStyle = P.isDark ? rgbStr(this.accentBright) : rgba(this.accentRgb, 0.9);
        ctx.fillRect(mx - 1, Math.round(sparkY), 4, 8);
      }
    }

    drawPathways(ctx, P) {
      // North to About HQ
      this.drawRoadRect(ctx, P, 488, 250, 48, 100, "v");
      // South to Notice Board Gate & beyond
      this.drawRoadRect(ctx, P, 488, 444, 48, 256, "v");
      // West to Partners Hall
      this.drawRoadRect(ctx, P, 184, 370, 260, 44, "h");
      // Vertical spur into Partners Hall door
      this.drawRoadRect(ctx, P, 184, 344, 48, 32, "v");
      // East to Events Stadium & Contact Desk
      this.drawRoadRect(ctx, P, 580, 370, 242, 44, "h");
      // Spur up to Events Stadium
      this.drawRoadRect(ctx, P, 774, 330, 48, 48, "v");
      // Spur down to Contact Desk
      this.drawRoadRect(ctx, P, 756, 408, 44, 198, "v");
      // Cozy loop to Dev Garden / Chai Stall area
      this.drawRoadRect(ctx, P, 184, 408, 36, 98, "v");

      // Rounded curb corner blocks where streets meet intersections
      const corners = [
        [482, 318], [534, 318], [482, 460], [534, 460],
        [182, 368], [232, 368], [770, 368], [820, 368],
      ];
      ctx.fillStyle = P.isDark ? "#324066" : "#D6CEC0";
      for (const [cx, cy] of corners) {
        ctx.beginPath();
        ctx.arc(cx, cy, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crisp zebra crosswalk stripes on all 4 sides of the central plaza!
      ctx.fillStyle = P.isDark ? "rgba(226,232,240,0.28)" : "rgba(255,255,255,0.82)";
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(492 + i * 11, 314, 7, 4); // North crosswalk
        ctx.fillRect(492 + i * 11, 474, 7, 4); // South crosswalk
        ctx.fillRect(410, 374 + i * 10, 4, 6); // West crosswalk
        ctx.fillRect(610, 374 + i * 10, 4, 6); // East crosswalk
      }

      // Central HC Plaza (layered octagonal cobblestone terrace with soft shadow)
      const px = 422;
      const py = 324;
      const pw = 180;
      const ph = 136;

      ctx.fillStyle = P.shadow;
      ctx.fillRect(px + 14, py + 2, pw - 24, ph + 8);
      ctx.fillRect(px + 2, py + 16, pw + 4, ph - 22);

      ctx.fillStyle = P.plazaRim;
      ctx.fillRect(px + 12, py - 4, pw - 24, ph + 8);
      ctx.fillRect(px - 4, py + 12, pw + 8, ph - 24);

      ctx.fillStyle = P.plaza;
      ctx.fillRect(px + 14, py, pw - 28, ph);
      ctx.fillRect(px, py + 14, pw, ph - 28);

      // Subtle mosaic stone tile pattern inside plaza
      ctx.fillStyle = P.plazaAlt;
      for (let ty = py + 8; ty < py + ph - 8; ty += 16) {
        for (let tx = px + 8; tx < px + pw - 8; tx += 16) {
          if (tx < px + 14 && (ty < py + 14 || ty > py + ph - 28)) continue;
          if (tx > px + pw - 28 && (ty < py + 14 || ty > py + ph - 28)) continue;
          if ((((tx - px) / 16) + ((ty - py) / 16)) % 2 === 0) {
            ctx.fillRect(tx, ty, 16, 16);
          }
        }
      }

      // Glowing inlaid ring around the fountain
      ctx.strokeStyle = rgba(this.accentRgb, P.isDark ? 0.65 : 0.45);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(this.fountain.x, this.fountain.y, 68, 48, 0, 0, Math.PI * 2);
      ctx.stroke();

      const nodes = [
        [this.fountain.x - 68, this.fountain.y],
        [this.fountain.x + 68, this.fountain.y],
        [this.fountain.x, this.fountain.y - 48],
        [this.fountain.x, this.fountain.y + 48],
      ];
      for (const [nx, ny] of nodes) {
        ctx.fillStyle = rgbStr(this.accentBright);
        ctx.fillRect(nx - 3, ny - 3, 6, 6);
      }

      if (P.isDark) {
        const g = ctx.createRadialGradient(
          this.fountain.x, this.fountain.y, 12,
          this.fountain.x, this.fountain.y, 96
        );
        g.addColorStop(0, rgba(this.accentRgb, 0.25));
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(this.fountain.x, this.fountain.y, 98, 72, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawPerimeter(ctx, P) {
      // Rich dark forest grass outer backing (no flat rectangle box!)
      ctx.fillStyle = P.hedge;
      ctx.fillRect(0, 0, WORLD_W, 42);
      ctx.fillRect(0, WORLD_H - 40, WORLD_W, 40);
      ctx.fillRect(0, 0, 36, WORLD_H);
      ctx.fillRect(WORLD_W - 36, 0, 36, WORLD_H);

      // Cozy wooden / wrought-iron town fence framing all 4 edges!
      const fenceCol = P.isDark ? "#475569" : "#8B5E3C";
      const railCol = P.isDark ? "#334155" : "#A97851";
      ctx.fillStyle = railCol;
      ctx.fillRect(36, 44, WORLD_W - 72, 3);
      ctx.fillRect(36, WORLD_H - 46, WORLD_W - 72, 3);
      ctx.fillRect(38, 44, 3, WORLD_H - 88);
      ctx.fillRect(WORLD_W - 41, 44, 3, WORLD_H - 88);

      // Fence posts + subtle glowing finial caps on corner/major posts
      for (let fx = 36; fx <= WORLD_W - 36; fx += 24) {
        ctx.fillStyle = fenceCol;
        ctx.fillRect(fx - 2, 39, 4, 12);
        ctx.fillRect(fx - 2, WORLD_H - 50, 4, 12);
        if (fx % 96 === 36) {
          ctx.fillStyle = rgba(this.accentBright, P.isDark ? 0.8 : 0.45);
          ctx.fillRect(fx - 1, 38, 2, 2);
          ctx.fillRect(fx - 1, WORLD_H - 51, 2, 2);
        }
      }
      for (let fy = 44; fy <= WORLD_H - 44; fy += 24) {
        ctx.fillStyle = fenceCol;
        ctx.fillRect(36, fy - 2, 6, 4);
        ctx.fillRect(WORLD_W - 42, fy - 2, 6, 4);
      }

      // Subtle night border stars
      if (P.isDark) {
        for (const s of this.stars) {
          if (s.x > 36 && s.x < WORLD_W - 36 && s.y > 42 && s.y < WORLD_H - 42) continue;
          const tw = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(this.time * 2 + s.p));
          ctx.fillStyle = `rgba(226, 232, 240, ${tw})`;
          ctx.fillRect(Math.round(s.x), Math.round(s.y), s.r, s.r);
        }
      }
    }

    drawDoorPads(ctx, P) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 4);
      for (const b of this.buildings) {
        const isNear = this.nearbyBuilding && this.nearbyBuilding.id === b.id;
        const isHover = this.hoveredBuilding && this.hoveredBuilding.id === b.id;
        const dx = b.door.x;
        const dy = b.id === "notice" ? b.y + 8 : b.door.y + 10;

        // Glowing welcome mat / diamond marker
        ctx.fillStyle = rgba(this.accentRgb, isNear ? 0.45 : isHover ? 0.32 : 0.16 + pulse * 0.1);
        ctx.fillRect(dx - 16, dy - 6, 32, 12);

        ctx.strokeStyle = rgba(this.accentBright, isNear ? 1 : 0.55 + pulse * 0.35);
        ctx.lineWidth = isNear ? 2 : 1;
        ctx.strokeRect(dx - 16, dy - 6, 32, 12);

        // Little chevron beacon
        if (isNear || isHover) {
          const bounce = Math.sin(this.time * 6) * 2;
          ctx.fillStyle = rgbStr(this.accentBright);
          ctx.fillRect(dx - 3, dy + 10 + bounce, 6, 2);
          ctx.fillRect(dx - 1, dy + 12 + bounce, 2, 2);
        }
      }
    }

    drawFountain(ctx, P) {
      const fx = this.fountain.x;
      const fy = this.fountain.y;

      // Ground shadow
      ctx.fillStyle = P.shadow;
      ctx.beginPath();
      ctx.ellipse(fx + 3, fy + 8, 38, 25, 0, 0, Math.PI * 2);
      ctx.fill();

      // Stone basin outer rim
      ctx.fillStyle = P.isDark ? "#283558" : "#CBD5E1";
      ctx.beginPath();
      ctx.ellipse(fx, fy, 36, 24, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = P.isDark ? "#415280" : "#F1F5F9";
      ctx.beginPath();
      ctx.ellipse(fx, fy - 4, 36, 22, 0, 0, Math.PI * 2);
      ctx.fill();

      // Animated pixel water (dynamically accent-synced!)
      ctx.fillStyle = P.waterA;
      ctx.beginPath();
      ctx.ellipse(fx, fy - 3, 29, 17, 0, 0, Math.PI * 2);
      ctx.fill();

      // Luminous accent inner pool glow
      ctx.fillStyle = P.waterB;
      ctx.beginPath();
      ctx.ellipse(fx, fy - 3, 20, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      // Ripples
      const r1 = 8 + ((this.time * 16) % 20);
      const r2 = 8 + (((this.time * 16) + 10) % 20);
      for (const r of [r1, r2]) {
        const a = Math.max(0, 1 - (r - 8) / 20) * 0.72;
        ctx.strokeStyle = `rgba(224, 242, 254, ${a})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(fx, fy - 3, r, r * 0.56, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Center pedestal
      ctx.fillStyle = P.isDark ? "#334168" : "#E2E8F0";
      ctx.fillRect(fx - 7, fy - 16, 14, 15);
      ctx.fillStyle = P.isDark ? "#4C6092" : "#FFFFFF";
      ctx.fillRect(fx - 9, fy - 18, 18, 4);

      // Tiny pixel water jets
      const jetH = Math.sin(this.time * 10) * 2;
      ctx.fillStyle = "#E0F2FE";
      ctx.fillRect(fx - 10, fy - 14 + jetH, 2, 7);
      ctx.fillRect(fx + 8, fy - 14 - jetH, 2, 7);
      ctx.fillRect(fx - 12, fy - 7, 2, 3);
      ctx.fillRect(fx + 10, fy - 7, 2, 3);

      // Floating HACK COMMUNITY (HC </>) Logo above the central fountain (replacing the diamond!)
      const bob = Math.sin(this.time * 2.8) * 3;
      const ly = fy - 34 + bob;

      // Glowing circular hologram halo
      const haloR = 26;
      const g = ctx.createRadialGradient(fx, ly, 4, fx, ly, haloR);
      g.addColorStop(0, rgba(this.accentBright, P.isDark ? 0.55 : 0.34));
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fx, ly, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Ground projection ellipse on pedestal
      ctx.strokeStyle = rgba(this.accentBright, 0.55 + 0.25 * Math.sin(this.time * 4));
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(fx, fy - 18, 14, 4, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Crisp floating HC </> emblem badge
      ctx.save();
      ctx.translate(fx, ly);
      const badgeW = 36;
      const badgeH = 22;
      ctx.fillStyle = P.isDark ? "rgba(7, 11, 26, 0.92)" : "rgba(15, 23, 42, 0.92)";
      ctx.fillRect(-badgeW / 2, -badgeH / 2, badgeW, badgeH);
      ctx.strokeStyle = rgbStr(this.accentBright);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-badgeW / 2 + 0.5, -badgeH / 2 + 0.5, badgeW - 1, badgeH - 1);

      // Crisp mini HC </> vector mark scaled cleanly inside the floating badge
      ctx.scale(0.24, 0.24);
      ctx.translate(-60, -42);
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.moveTo(8, 10); ctx.lineTo(26, 10); ctx.lineTo(26, 34); ctx.lineTo(42, 34);
      ctx.lineTo(42, 10); ctx.lineTo(60, 10); ctx.lineTo(60, 74); ctx.lineTo(42, 74);
      ctx.lineTo(42, 50); ctx.lineTo(26, 50); ctx.lineTo(26, 74); ctx.lineTo(8, 74);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = rgbStr(this.accentBright);
      ctx.beginPath();
      ctx.moveTo(108, 26.5);
      ctx.bezierCurveTo(101.2, 15.6, 89.2, 9, 75.5, 9);
      ctx.bezierCurveTo(66.2, 9, 57.5, 12.2, 50.8, 17.6);
      ctx.lineTo(44, 26); ctx.lineTo(44, 58); ctx.lineTo(50.8, 66.4);
      ctx.bezierCurveTo(57.5, 71.8, 66.2, 75, 75.5, 75);
      ctx.bezierCurveTo(89.2, 75, 101.2, 68.4, 108, 57.5);
      ctx.lineTo(92.6, 49.4);
      ctx.bezierCurveTo(88.8, 54.8, 82.6, 58.2, 75.5, 58.2);
      ctx.bezierCurveTo(67.4, 58.2, 60.4, 53.6, 57, 46.8);
      ctx.lineTo(57, 37.2);
      ctx.bezierCurveTo(60.4, 30.4, 67.4, 25.8, 75.5, 25.8);
      ctx.bezierCurveTo(82.6, 25.8, 88.8, 29.2, 92.6, 34.6);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(72, 35.5); ctx.lineTo(65, 42); ctx.lineTo(72, 48.5);
      ctx.moveTo(87.5, 35.5); ctx.lineTo(94.5, 42); ctx.lineTo(87.5, 48.5);
      ctx.moveTo(82.5, 32.5); ctx.lineTo(77, 51.5);
      ctx.stroke();
      ctx.restore();
    }

    drawBuilding(ctx, P, b) {
      const isHover = this.hoveredBuilding && this.hoveredBuilding.id === b.id;
      const isNear = this.nearbyBuilding && this.nearbyBuilding.id === b.id;

      // Ground drop shadow
      ctx.fillStyle = P.shadow;
      ctx.fillRect(b.x + 8, b.y + 24, b.w, b.h - 14);

      // Dispatch custom architectural pixel art per building!
      switch (b.id) {
        case "about":
          this.drawAboutHQ(ctx, P, b);
          break;
        case "events":
          this.drawOpenVerseArena(ctx, P, b);
          break;
        case "partners":
          this.drawPartnersHall(ctx, P, b);
          break;
        case "contact":
          this.drawContactDesk(ctx, P, b);
          break;
        case "notice":
          this.drawNoticeGate(ctx, P, b);
          break;
      }

      // Hover / Near crisp glowing selection frame
      if (isHover || isNear) {
        ctx.strokeStyle = rgba(this.accentBright, isNear ? 0.92 : 0.65);
        ctx.lineWidth = 2;
        ctx.strokeRect(b.x - 2, b.y + 12, b.w + 4, b.h - 10);
      }

      // Crisp floating building plate label
      this.drawSignPlate(ctx, P, b.x + b.w / 2, b.y - 2, b.label.toUpperCase(), isNear || isHover);
    }

    drawSignPlate(ctx, P, cx, cy, text, active) {
      // Compact, softer semi-transparent pill tag so artwork takes center stage
      ctx.font = 'bold 6.5px "JetBrains Mono", monospace';
      const tw = ctx.measureText(text).width;
      const pw = Math.ceil(tw + 12);
      const ph = 12;
      const x = Math.round(cx - pw / 2);
      const y = Math.round(cy - ph / 2);

      ctx.fillStyle = P.isDark ? "rgba(7, 11, 24, 0.72)" : "rgba(255, 255, 255, 0.78)";
      ctx.fillRect(x + 2, y, pw - 4, ph);
      ctx.fillRect(x, y + 2, pw, ph - 4);
      ctx.strokeStyle = active ? rgbStr(this.accentBright) : rgba(this.accentRgb, P.isDark ? 0.45 : 0.42);
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, pw - 1, ph - 1);

      ctx.fillStyle = active ? rgbStr(this.accentBright) : (P.isDark ? "#E2E8F0" : "#1E293B");
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, Math.round(cx), Math.round(cy + 0.5));
    }

    /* 1. ABOUT HQ — Iconic Central Skyscraper with Glowing HC Sign */
    drawAboutHQ(ctx, P, b) {
      const { x, y, w, h } = b;

      // Antenna spire + blinking beacon
      ctx.fillStyle = P.isDark ? "#64748B" : "#475569";
      ctx.fillRect(x + 48, y + 8, 3, 28);
      ctx.fillRect(x + 132, y + 14, 3, 22);
      const blink = Math.sin(this.time * 5) > 0;
      ctx.fillStyle = blink ? "#F43F5E" : "#881337";
      ctx.fillRect(x + 48, y + 5, 3, 4);
      ctx.fillStyle = blink ? rgbStr(this.accentBright) : rgbStr(this.accentDeep);
      ctx.fillRect(x + 132, y + 11, 3, 4);

      // Stepped upper crown
      ctx.fillStyle = P.roofDark;
      ctx.fillRect(x + 28, y + 26, w - 56, 26);
      ctx.fillStyle = P.roofMid;
      ctx.fillRect(x + 32, y + 30, w - 64, 18);

      // Main tower body
      ctx.fillStyle = P.wallDark;
      ctx.fillRect(x + 10, y + 48, w - 20, h - 48);
      ctx.fillStyle = P.wallMid;
      ctx.fillRect(x + 14, y + 52, w - 28, h - 56);

      // Side wings
      ctx.fillStyle = P.wallDark;
      ctx.fillRect(x, y + 92, 16, h - 92);
      ctx.fillRect(x + w - 16, y + 92, 16, h - 92);
      ctx.fillStyle = rgba(this.accentRgb, P.isDark ? 0.68 : 0.5);
      ctx.fillRect(x + 2, y + 94, 3, h - 98);
      ctx.fillRect(x + w - 5, y + 94, 3, h - 98);

      // Vertical accent neon pillars
      ctx.fillStyle = rgba(this.accentRgb, P.isDark ? 0.85 : 0.65);
      ctx.fillRect(x + 14, y + 52, 4, h - 56);
      ctx.fillRect(x + w - 18, y + 52, 4, h - 56);

      // Giant Rooftop Glowing "HC" Neon Sign
      const sx = x + w / 2;
      const sy = y + 38;
      if (P.isDark) {
        ctx.fillStyle = rgba(this.accentRgb, 0.28);
        ctx.fillRect(sx - 28, sy - 10, 56, 20);
      }
      ctx.fillStyle = "#090E1F";
      ctx.fillRect(sx - 24, sy - 8, 48, 16);
      ctx.strokeStyle = rgbStr(this.accentBright);
      ctx.lineWidth = 1;
      ctx.strokeRect(sx - 24.5, sy - 8.5, 49, 17);

      ctx.font = 'bold 11px "Press Start 2P", monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText("H", sx - 10, sy + 1);
      ctx.fillStyle = rgbStr(this.accentBright);
      ctx.fillText("C", sx + 9, sy + 1);

      // Tall developer office windows with animated server rack glow pips
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 5; col++) {
          const wx = x + 28 + col * 26;
          const wy = y + 64 + row * 20;
          const lit = ((row * 5 + col + Math.floor(this.time * 0.4)) % 3) !== 0;
          ctx.fillStyle = lit
            ? (col === 2 ? rgba(this.accentBright, 0.85) : P.isDark ? "#38BDF8" : "#93C5FD")
            : P.windowOff;
          ctx.fillRect(wx, wy, 18, 12);
          ctx.fillStyle = "rgba(255,255,255,0.18)";
          ctx.fillRect(wx + 2, wy + 2, 14, 2);
        }
      }

      // Grand Lobby Glass Entrance
      const lx = x + w / 2 - 28;
      const ly = y + h - 32;
      ctx.fillStyle = P.roofDark;
      ctx.fillRect(lx - 6, ly - 8, 68, 40);
      ctx.fillStyle = rgbStr(this.accentRgb);
      ctx.fillRect(lx - 6, ly - 8, 68, 4);

      ctx.fillStyle = P.isDark ? "#0C2142" : "#BAE6FD";
      ctx.fillRect(lx, ly, 56, 32);
      ctx.fillStyle = P.isDark ? "rgba(254, 240, 138, 0.35)" : "rgba(255,255,255,0.5)";
      ctx.fillRect(lx + 10, ly + 4, 36, 26);
      // Door split
      ctx.fillStyle = P.roofDark;
      ctx.fillRect(lx + 27, ly, 2, 32);

      // Rooftop AC unit with tiny blinking LED
      ctx.fillStyle = P.isDark ? "#475569" : "#94A3B8";
      ctx.fillRect(x + 36, y + 32, 16, 12);
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(x + 39, y + 35, 6, 6);
      ctx.fillStyle = Math.sin(this.time * 4) > 0 ? "#22C55E" : "#0F172A";
      ctx.fillRect(x + 48, y + 35, 2, 2);

      // Flower boxes under ground-floor windows
      for (const fx of [x + 28, x + w - 46]) {
        ctx.fillStyle = "#7C4A2D";
        ctx.fillRect(fx, y + 116, 18, 4);
        ctx.fillStyle = "#22C55E";
        ctx.fillRect(fx + 1, y + 114, 16, 2);
        ctx.fillStyle = "#F472B6";
        ctx.fillRect(fx + 3, y + 113, 3, 2);
        ctx.fillStyle = "#FDE047";
        ctx.fillRect(fx + 11, y + 113, 3, 2);
      }

      // Warm light pool spilling out of lobby doors onto the pavement
      const lg = ctx.createRadialGradient(x + w / 2, y + h + 2, 4, x + w / 2, y + h + 6, 40);
      lg.addColorStop(0, P.isDark ? "rgba(254, 240, 138, 0.24)" : "rgba(254, 240, 138, 0.14)");
      lg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h + 6, 40, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    /* 2. OPENVERSE ARENA — Large Hackathon Stadium with LED Marquee Banners */
    drawOpenVerseArena(ctx, P, b) {
      const { x, y, w, h } = b;

      // Twin glowing vertical stadium pylons
      ctx.fillStyle = P.roofDark;
      ctx.fillRect(x + 8, y + 10, 14, h - 10);
      ctx.fillRect(x + w - 22, y + 10, 14, h - 10);
      const pylonGlow = 0.65 + 0.35 * Math.sin(this.time * 4.5);
      ctx.fillStyle = rgba(this.accentBright, pylonGlow);
      ctx.fillRect(x + 13, y + 14, 4, h - 22);
      ctx.fillRect(x + w - 17, y + 14, 4, h - 22);

      // Curved cyber-truss dome roof
      ctx.fillStyle = P.roofDark;
      ctx.fillRect(x + 26, y + 20, w - 52, 46);
      ctx.fillStyle = P.roofMid;
      ctx.fillRect(x + 18, y + 32, w - 36, 36);
      // Roof diagonal steel ribs
      ctx.fillStyle = P.isDark ? "#2E3B61" : "#64748B";
      for (let rx = x + 36; rx < x + w - 32; rx += 22) {
        ctx.fillRect(rx, y + 22, 4, 42);
      }
      // Roof glow strip
      ctx.fillStyle = rgbStr(this.accentRgb);
      ctx.fillRect(x + 18, y + 60, w - 36, 4);

      // Arena facade body
      ctx.fillStyle = P.wallDark;
      ctx.fillRect(x + 16, y + 64, w - 32, h - 64);
      ctx.fillStyle = P.wallMid;
      ctx.fillRect(x + 20, y + 68, w - 40, h - 72);

      // Scrolling LED Pixel Marquee Banner (vibrant cyan/magenta rim!)
      const mx = x + 28;
      const my = y + 74;
      const mw = w - 56;
      ctx.fillStyle = "#08061C";
      ctx.fillRect(mx, my, mw, 18);
      ctx.strokeStyle = Math.sin(this.time * 4) > 0 ? "#22D3EE" : "#F472B6";
      ctx.lineWidth = 1.2;
      ctx.strokeRect(mx + 0.5, my + 0.5, mw - 1, 17);

      ctx.save();
      ctx.beginPath();
      ctx.rect(mx + 2, my + 2, mw - 4, 14);
      ctx.clip();
      const marquee = "EVENTS ★ HACKATHONS ★ BUILD SPRINTS ★ ";
      ctx.font = 'bold 8px "JetBrains Mono", monospace';
      ctx.fillStyle = "#22D3EE";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const scroll = (this.time * 34) % 240;
      ctx.fillText(marquee + marquee, mx + 6 - scroll, my + 9.5);
      ctx.restore();

      // Vibrant violet / neon-purple stadium banners!
      for (const bx of [x + 30, x + w - 48]) {
        ctx.fillStyle = "#7C3AED";
        ctx.fillRect(bx, y + 100, 18, 34);
        ctx.fillStyle = "#F472B6";
        ctx.fillRect(bx, y + 100, 18, 4);
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        ctx.fillRect(bx + 4, y + 108, 10, 3);
        ctx.fillRect(bx + 4, y + 115, 10, 3);
        ctx.fillRect(bx + 4, y + 122, 6, 3);
      }

      // Grand Stadium Doors
      const dx = x + w / 2 - 34;
      const dy = y + h - 38;
      ctx.fillStyle = P.roofDark;
      ctx.fillRect(dx - 6, dy - 6, 80, 44);
      ctx.fillStyle = P.isDark ? "#0D2448" : "#DBEAFE";
      ctx.fillRect(dx, dy, 68, 38);
      ctx.fillStyle = rgbStr(this.accentBright);
      ctx.fillRect(dx, dy - 4, 68, 3);
      // 3 glass arches
      ctx.fillStyle = P.roofDark;
      ctx.fillRect(dx + 22, dy, 2, 38);
      ctx.fillRect(dx + 44, dy, 2, 38);

      // Tiny floating trophy icon over roof
      const ty = y + 12 + Math.sin(this.time * 3) * 2;
      ctx.fillStyle = "#FBBF24";
      ctx.fillRect(x + w / 2 - 5, ty, 10, 6);
      ctx.fillRect(x + w / 2 - 2, ty + 6, 4, 4);
      ctx.fillRect(x + w / 2 - 4, ty + 10, 8, 2);

      // Subtle brick siding texture across facade
      ctx.fillStyle = P.isDark ? "rgba(255,255,255,0.035)" : "rgba(15,23,42,0.05)";
      for (let sy = y + 100; sy < y + h - 6; sy += 8) {
        ctx.fillRect(x + 22, sy, w - 44, 1);
      }

      // Warm light pool spilling out of Events doors
      const eg = ctx.createRadialGradient(x + w / 2, y + h + 2, 6, x + w / 2, y + h + 8, 48);
      eg.addColorStop(0, P.isDark ? rgba(this.accentBright, 0.26) : "rgba(254, 240, 138, 0.12)");
      eg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h + 8, 48, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      // Colorful neon flags / bunting strung across roof edge
      const flagColors = [rgbStr(this.accentBright), "#F43F5E", "#FBBF24", "#10B981", "#38BDF8"];
      ctx.strokeStyle = P.isDark ? "#64748B" : "#475569";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 20, y + 66);
      ctx.quadraticCurveTo(x + w / 2, y + 74, x + w - 20, y + 66);
      ctx.stroke();
      for (let i = 0; i < 10; i++) {
        const t = (i + 0.5) / 10;
        const fx = x + 22 + t * (w - 44);
        const fy = y + 66 + Math.sin(t * Math.PI) * 5;
        ctx.fillStyle = flagColors[i % flagColors.length];
        ctx.fillRect(Math.round(fx) - 2, Math.round(fy), 5, 5);
      }
    }

    /* 3. PARTNERS HALL — Sleek Geodesic Glass Tech Dome */
    drawPartnersHall(ctx, P, b) {
      const { x, y, w, h } = b;
      const cx = x + w / 2;

      // Stone base colonnade
      ctx.fillStyle = P.wallDark;
      ctx.fillRect(x + 12, y + h - 42, w - 24, 42);
      ctx.fillStyle = P.wallMid;
      ctx.fillRect(x + 16, y + h - 38, w - 32, 34);

      // Shimmering aqua / teal glass geodesic dome!
      ctx.fillStyle = P.isDark ? "#0F766E" : "#2DD4BF";
      ctx.beginPath();
      ctx.ellipse(cx, y + h - 38, w / 2 - 14, 72, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      // Glowing inner aqua atrium light
      ctx.fillStyle = P.isDark ? "rgba(94, 234, 212, 0.34)" : "rgba(204, 251, 241, 0.55)";
      ctx.beginPath();
      ctx.ellipse(cx, y + h - 38, w / 2 - 34, 52, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      // Geodesic lattice lines
      ctx.strokeStyle = P.isDark ? rgba(this.accentBright, 0.58) : "rgba(255,255,255,0.85)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(cx, y + h - 38, w / 2 - 14, 72, 0, Math.PI, Math.PI * 2);
      ctx.stroke();

      for (const frac of [-0.55, 0, 0.55]) {
        ctx.beginPath();
        ctx.moveTo(cx, y + h - 110);
        ctx.lineTo(cx + frac * (w / 2 - 14), y + h - 38);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(cx, y + h - 68, w / 2 - 32, 16, 0, Math.PI, Math.PI * 2);
      ctx.stroke();

      // Fluttering partner pennants on sides
      const wave = Math.sin(this.time * 5) * 2;
      for (const side of [-1, 1]) {
        const px = cx + side * (w / 2 - 10);
        ctx.fillStyle = P.isDark ? "#94A3B8" : "#475569";
        ctx.fillRect(px, y + h - 68, 2, 32);
        ctx.fillStyle = side === -1 ? rgbStr(this.accentRgb) : "#06B6D4";
        ctx.fillRect(px + (side === -1 ? 2 : -14), y + h - 66 + wave * 0.4, 12, 8);
      }

      // Colonnade pillars
      ctx.fillStyle = P.wallLight;
      for (let i = 0; i < 6; i++) {
        const colX = x + 24 + i * 28;
        if (i === 2 || i === 3) continue;
        ctx.fillRect(colX, y + h - 38, 6, 36);
      }

      // Diagonal specular glass reflections across Partners Hall dome
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, y + h - 38, w / 2 - 14, 72, 0, Math.PI, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = P.isDark ? "rgba(255, 255, 255, 0.14)" : "rgba(255, 255, 255, 0.42)";
      ctx.beginPath();
      ctx.moveTo(cx - 48, y + 32);
      ctx.lineTo(cx - 26, y + 32);
      ctx.lineTo(cx - 58, y + h - 38);
      ctx.lineTo(cx - 80, y + h - 38);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Arched glowing door
      ctx.fillStyle = P.roofDark;
      ctx.fillRect(cx - 24, y + h - 34, 48, 34);
      ctx.fillStyle = rgbStr(this.accentRgb);
      ctx.fillRect(cx - 24, y + h - 36, 48, 4);
      ctx.fillStyle = P.isDark ? "#0D2448" : "#E0F2FE";
      ctx.fillRect(cx - 19, y + h - 29, 38, 29);
      ctx.fillStyle = P.roofDark;
      ctx.fillRect(cx - 1, y + h - 29, 2, 29);

      // Soft warm doorway glow onto pavement
      const pg = ctx.createRadialGradient(cx, y + h + 2, 4, cx, y + h + 6, 36);
      pg.addColorStop(0, P.isDark ? rgba(this.accentBright, 0.24) : "rgba(254, 240, 138, 0.12)");
      pg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.ellipse(cx, y + h + 6, 36, 14, 0, 0, Math.PI * 2);
      ctx.fill();

      // Floating network-node hologram above dome peak
      const ny = y + 18 + Math.sin(this.time * 2.8) * 3;
      ctx.strokeStyle = rgba(this.accentBright, 0.8);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - 10, ny + 4);
      ctx.lineTo(cx, ny - 4);
      ctx.lineTo(cx + 10, ny + 4);
      ctx.stroke();
      for (const [dx, dy] of [[-10, 4], [0, -4], [10, 4]]) {
        ctx.fillStyle = rgbStr(this.accentBright);
        ctx.fillRect(cx + dx - 2, ny + dy - 2, 4, 4);
      }
    }

    /* 4. CONTACT DESK — Cozy Glowing Comms Booth / Mailbox Kiosk */
    drawContactDesk(ctx, P, b) {
      const { x, y, w, h } = b;

      // Mini satellite dish on roof
      ctx.fillStyle = P.isDark ? "#94A3B8" : "#64748B";
      ctx.fillRect(x + 30, y + 16, 3, 18);
      ctx.fillStyle = P.wallLight;
      ctx.beginPath();
      ctx.arc(x + 32, y + 16, 8, Math.PI * 0.8, Math.PI * 1.9);
      ctx.fill();

      // Main kiosk structure
      ctx.fillStyle = P.roofDark;
      ctx.fillRect(x + 12, y + 32, w - 34, 18);
      ctx.fillStyle = P.wallDark;
      ctx.fillRect(x + 14, y + 48, w - 38, h - 48);
      ctx.fillStyle = P.wallMid;
      ctx.fillRect(x + 18, y + 52, w - 46, h - 56);

      // Bright cobalt / indigo striped awning!
      const ay = y + 50;
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? "#4F46E5" : "#2563EB";
        ctx.fillRect(x + 14 + i * 16, ay, 16, 12);
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        ctx.fillRect(x + 14 + i * 16, ay, 16, 2);
      }

      // Warm glowing amber terminal window
      ctx.fillStyle = "#F59E0B";
      ctx.fillRect(x + 28, y + 72, 50, 26);
      ctx.fillStyle = "#FDE68A";
      ctx.fillRect(x + 30, y + 74, 46, 20);
      ctx.fillStyle = "rgba(15,23,42,0.22)";
      ctx.fillRect(x + 28, y + 72, 50, 4);
      ctx.fillStyle = P.roofDark;
      ctx.fillRect(x + 24, y + 96, 58, 5); // Service counter ledge

      // Cozy wooden flower box beneath the comms window
      ctx.fillStyle = "#7C4A2D";
      ctx.fillRect(x + 32, y + 101, 42, 6);
      ctx.fillStyle = "#22C55E";
      ctx.fillRect(x + 34, y + 99, 38, 3);
      ctx.fillStyle = "#F472B6"; ctx.fillRect(x + 38, y + 98, 3, 2);
      ctx.fillStyle = "#FDE047"; ctx.fillRect(x + 51, y + 98, 3, 2);
      ctx.fillStyle = "#38BDF8"; ctx.fillRect(x + 63, y + 98, 3, 2);

      // Warm golden light spilling onto pavement in front of Contact Desk
      const cg = ctx.createRadialGradient(x + 108, y + h + 2, 4, x + 108, y + h + 6, 36);
      cg.addColorStop(0, P.isDark ? "rgba(252, 211, 77, 0.25)" : "rgba(252, 211, 77, 0.14)");
      cg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(x + 108, y + h + 6, 36, 14, 0, 0, Math.PI * 2);
      ctx.fill();

      // Kiosk door
      ctx.fillStyle = P.roofDark;
      ctx.fillRect(x + 92, y + 72, 34, h - 72);
      ctx.fillStyle = P.isDark ? "#0D2448" : "#DBEAFE";
      ctx.fillRect(x + 96, y + 76, 26, h - 76);
      ctx.fillStyle = rgbStr(this.accentBright);
      ctx.fillRect(x + 96, y + 74, 26, 3);

      // Glowing Neon Pixel Mailbox right beside the booth!
      const mbx = x + w - 16;
      const mby = y + h - 30;
      ctx.fillStyle = P.isDark ? "#475569" : "#334155";
      ctx.fillRect(mbx + 5, mby + 12, 4, 18);
      ctx.fillStyle = rgbStr(this.accentRgb);
      ctx.fillRect(mbx, mby, 15, 14);
      ctx.fillStyle = "#F43F5E";
      ctx.fillRect(mbx + 13, mby - 5, 2, 7); // Flag
      ctx.fillRect(mbx + 13, mby - 5, 5, 3);

      // Bobbing glowing envelope hologram above roof
      const ey = y + 18 + Math.sin(this.time * 3.4) * 3;
      const ex = x + w / 2 - 14;
      ctx.fillStyle = rgbStr(this.accentBright);
      ctx.fillRect(ex - 9, ey - 6, 18, 12);
      ctx.strokeStyle = P.isDark ? "#070914" : "#0F172A";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(ex - 9, ey - 6);
      ctx.lineTo(ex, ey + 1);
      ctx.lineTo(ex + 9, ey - 6);
      ctx.stroke();
    }

    /* 5. NOTICE BOARD / UPCOMING GATE */
    drawNoticeGate(ctx, P, b) {
      const { x, y, w, h } = b;

      // Twin cyber archway pillars
      for (const px of [x + 8, x + w - 24]) {
        ctx.fillStyle = P.roofDark;
        ctx.fillRect(px, y + 14, 16, h - 14);
        ctx.fillStyle = P.wallLight;
        ctx.fillRect(px + 2, y + 18, 12, h - 22);
        ctx.fillStyle = rgbStr(this.accentRgb);
        ctx.fillRect(px + 6, y + 20, 4, h - 26);
      }

      // Top overhead arch beam
      ctx.fillStyle = P.roofDark;
      ctx.fillRect(x + 4, y + 10, w - 8, 16);
      ctx.fillStyle = rgba(this.accentRgb, 0.9);
      ctx.fillRect(x + 8, y + 12, w - 16, 3);
      ctx.fillStyle = rgba(this.accentBright, 0.8);
      ctx.fillRect(x + 8, y + 22, w - 16, 2);

      // Center illuminated pixel notice board stand
      const bx = x + 36;
      const by = y + 36;
      const bw = w - 72;
      const bh = 44;

      ctx.fillStyle = P.isDark ? "#334155" : "#475569";
      ctx.fillRect(bx + 12, by + bh, 6, 12);
      ctx.fillRect(bx + bw - 18, by + bh, 6, 12);

      ctx.fillStyle = P.roofDark;
      ctx.fillRect(bx - 3, by - 3, bw + 6, bh + 6);
      ctx.fillStyle = P.isDark ? "#1C243D" : "#FEF3C7";
      ctx.fillRect(bx, by, bw, bh);

      // Pinned flyers on the bulletin board
      const flyers = [
        { dx: 8, dy: 8, fw: 24, fh: 26, c: "#60A5FA" },
        { dx: 40, dy: 6, fw: 34, fh: 22, c: "#FBBF24" },
        { dx: 82, dy: 9, fw: 28, fh: 24, c: "#34D399" },
      ];
      for (const fl of flyers) {
        ctx.fillStyle = P.isDark ? "#E2E8F0" : "#FFFFFF";
        ctx.fillRect(bx + fl.dx, by + fl.dy, fl.fw, fl.fh);
        ctx.fillStyle = fl.c;
        ctx.fillRect(bx + fl.dx, by + fl.dy, fl.fw, 6);
        ctx.fillStyle = "#64748B";
        ctx.fillRect(bx + fl.dx + 3, by + fl.dy + 10, fl.fw - 6, 2);
        ctx.fillRect(bx + fl.dx + 3, by + fl.dy + 15, fl.fw - 10, 2);
        // Pin
        ctx.fillStyle = "#F43F5E";
        ctx.fillRect(bx + fl.dx + fl.fw / 2 - 1, by + fl.dy - 1, 3, 3);
      }
    }

    drawVendingKiosk(ctx, P) {
      const { x, y, w, h } = this.vendingKiosk;
      ctx.fillStyle = P.shadow;
      ctx.fillRect(x + 2, y + 6, w, h);
      ctx.fillStyle = P.roofDark;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = P.isDark ? "#1E293B" : "#E2E8F0";
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
      // Glowing pixel screen
      const flick = Math.sin(this.time * 4) > 0 ? rgbStr(this.accentBright) : "#38BDF8";
      ctx.fillStyle = flick;
      ctx.fillRect(x + 5, y + 5, w - 10, 10);
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(x + 7, y + 17, w - 14, 4);
    }

    drawCat(ctx, P) {
      const c = this.cat;
      const x = Math.round(c.x);
      const y = Math.round(c.y);
      const purr = c.purrTimer > 0 ? Math.sin(this.time * 24) * 0.8 : Math.sin(this.time * 2.5) * 0.3;

      ctx.fillStyle = P.shadow;
      ctx.beginPath();
      ctx.ellipse(x, y + 4, 8, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Cozy ginger pixel cat body + curling tail
      ctx.fillStyle = "#F59E0B";
      ctx.fillRect(x - 6, y - 3 + purr, 11, 6);
      ctx.fillStyle = "#FEF3C7";
      ctx.fillRect(x - 4, y - 1 + purr, 4, 3);
      // Cat head + tiny ears
      ctx.fillStyle = "#F59E0B";
      ctx.fillRect(x + 3, y - 7 + purr, 6, 6);
      ctx.fillRect(x + 3, y - 9 + purr, 2, 2);
      ctx.fillRect(x + 7, y - 9 + purr, 2, 2);
      // Tiny wagging tail
      const wag = Math.sin(this.time * (c.purrTimer > 0 ? 12 : 3)) * 2;
      ctx.fillRect(x - 8, y - 5 + wag, 2, 4);
      // Cute eyes
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(x + 4, y - 5 + purr, 1, 1);
      ctx.fillRect(x + 7, y - 5 + purr, 1, 1);

      // Floating pixel hearts when petted!
      for (const ht of c.hearts) {
        ctx.globalAlpha = clamp(ht.life / ht.maxLife, 0, 1);
        ctx.fillStyle = "#FB7185";
        const hx = Math.round(ht.x);
        const hy = Math.round(ht.y);
        ctx.fillRect(hx - 2, hy - 1, 2, 2);
        ctx.fillRect(hx + 1, hy - 1, 2, 2);
        ctx.fillRect(hx - 1, hy + 1, 3, 2);
        ctx.fillRect(hx, hy + 3, 1, 1);
      }
      ctx.globalAlpha = 1;
    }

    drawDrone(ctx, P) {
      const d = this.drone;
      const dx = Math.round(d.x);
      const dy = Math.round(d.y + Math.sin(this.time * 4) * 3);

      // Soft moving shadow on the ground far below
      ctx.fillStyle = "rgba(0, 0, 0, 0.2)";
      ctx.beginPath();
      ctx.ellipse(dx, dy + 42, 9, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tiny pixel HC Drone body + spinning rotors + glowing accent LED
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(dx - 6, dy - 2, 12, 5);
      ctx.fillStyle = "#E2E8F0";
      ctx.fillRect(dx - 10, dy - 4, 5, 2);
      ctx.fillRect(dx + 5, dy - 4, 5, 2);
      const spin = Math.sin(this.time * 28) > 0 ? "#94A3B8" : "#F8FAFC";
      ctx.fillStyle = spin;
      ctx.fillRect(dx - 11, dy - 5, 7, 1);
      ctx.fillRect(dx + 4, dy - 5, 7, 1);
      // Glowing accent LED
      ctx.fillStyle = rgbStr(this.accentBright);
      ctx.fillRect(dx - 1, dy, 3, 2);
    }

    drawPlanter(ctx, P, x, y) {
      ctx.fillStyle = P.shadow;
      ctx.fillRect(x + 2, y + 4, 22, 12);
      ctx.fillStyle = P.isDark ? "#334155" : "#B8B09E";
      ctx.fillRect(x, y, 22, 12);
      ctx.fillStyle = P.isDark ? "#475569" : "#D6CEC0";
      ctx.fillRect(x + 1, y + 1, 20, 3);
      ctx.fillStyle = P.isDark ? "#155E4B" : "#3E9B58";
      ctx.fillRect(x + 3, y + 2, 16, 7);
      ctx.fillStyle = "#F472B6"; ctx.fillRect(x + 5, y + 3, 3, 3);
      ctx.fillStyle = "#FDE047"; ctx.fillRect(x + 13, y + 4, 3, 3);
    }

    drawCafeTable(ctx, P, ct) {
      const { x, y, stripe } = ct;
      ctx.fillStyle = P.shadow;
      ctx.beginPath();
      ctx.ellipse(x + 2, y + 10, 15, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      // Tiny wooden stools
      ctx.fillStyle = "#7C4A2D";
      ctx.fillRect(x - 13, y + 5, 5, 6);
      ctx.fillRect(x + 8, y + 5, 5, 6);
      // Round café table
      ctx.fillStyle = "#E2E8F0";
      ctx.beginPath();
      ctx.ellipse(x, y + 6, 8, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      // Umbrella pole & striped canopy
      ctx.fillStyle = "#475569";
      ctx.fillRect(x - 1, y - 10, 2, 16);
      ctx.fillStyle = stripe;
      ctx.beginPath();
      ctx.ellipse(x, y - 10, 13, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#FFFBEB";
      ctx.beginPath();
      ctx.ellipse(x, y - 11, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    drawBush(ctx, P, bs) {
      ctx.fillStyle = P.shadow;
      ctx.beginPath();
      ctx.ellipse(bs.x + 1, bs.y + 5, 10, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = P.treeDark;
      ctx.fillRect(bs.x - 9, bs.y - 3, 18, 9);
      ctx.fillStyle = P.treeMid;
      ctx.fillRect(bs.x - 7, bs.y - 7, 14, 7);
      ctx.fillStyle = P.treeLight;
      ctx.fillRect(bs.x - 4, bs.y - 8, 8, 4);
      // Tiny glowing berries
      ctx.fillStyle = P.isDark ? rgba(this.accentBright, 0.8) : "#FB7185";
      ctx.fillRect(bs.x - 4, bs.y - 2, 2, 2);
      ctx.fillRect(bs.x + 3, bs.y - 4, 2, 2);
    }

    drawAboutProps(ctx, P) {
      // Potted shrubs flanking About HQ doors
      for (const px of [462, 550]) {
        ctx.fillStyle = "#9A3412";
        ctx.fillRect(px, 250, 10, 7);
        ctx.fillStyle = P.treeMid;
        ctx.fillRect(px - 1, 243, 12, 8);
        ctx.fillStyle = P.treeLight;
        ctx.fillRect(px + 1, 241, 8, 4);
      }
      // Bike rack with 2 tiny pixel bikes
      ctx.fillStyle = "#64748B";
      ctx.fillRect(428, 252, 26, 3);
      for (const bx of [432, 444]) {
        ctx.fillStyle = "#38BDF8";
        ctx.fillRect(bx, 247, 8, 2);
        ctx.fillStyle = "#0F172A";
        ctx.fillRect(bx - 1, 249, 4, 4);
        ctx.fillRect(bx + 6, 249, 4, 4);
      }
    }

    drawEventsProps(ctx, P) {
      // Velvet rope event queue posts flanking Events doors
      for (const rx of [744, 838]) {
        ctx.fillStyle = "#FBBF24";
        ctx.fillRect(rx, 336, 3, 9);
        ctx.fillRect(rx + 12, 336, 3, 9);
        ctx.fillStyle = "#E11D48";
        ctx.fillRect(rx + 2, 339, 11, 2);
      }
      // Tiny snack / drink kiosk right beside Events
      ctx.fillStyle = P.shadow;
      ctx.fillRect(884, 326, 20, 14);
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(882, 318, 20, 18);
      ctx.fillStyle = "#F43F5E";
      ctx.fillRect(880, 314, 24, 6);
      ctx.fillStyle = "#FEF08A";
      ctx.fillRect(886, 322, 12, 8);
    }

    drawContactProps(ctx, P) {
      // Wooden delivery crate + potted plant outside Contact Desk
      ctx.fillStyle = P.shadow;
      ctx.fillRect(706, 566, 14, 12);
      ctx.fillStyle = "#92400E";
      ctx.fillRect(704, 558, 14, 14);
      ctx.fillStyle = "#B45309";
      ctx.fillRect(706, 560, 10, 10);
      ctx.fillStyle = "#78350F";
      ctx.fillRect(706, 564, 10, 2);
      // Potted plant
      ctx.fillStyle = "#C2410C";
      ctx.fillRect(724, 564, 8, 7);
      ctx.fillStyle = "#22C55E";
      ctx.fillRect(723, 558, 10, 7);
      ctx.fillStyle = "#86EFAC";
      ctx.fillRect(725, 556, 6, 4);
      // Bright classic red pixel mailbox accent!
      ctx.fillStyle = "#DC2626";
      ctx.fillRect(848, 542, 15, 14);
      ctx.fillStyle = "#EF4444";
      ctx.fillRect(849, 543, 13, 5);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(852, 549, 7, 2);
    }

    drawTree(ctx, P, t) {
      const s = t.s || 1;
      const sway = Math.sin(this.time * 1.9 + t.x * 0.05) * 1.5;
      const shade = t.shade || 0;
      const canopyDark = shade === 1 ? (P.isDark ? "#0B2435" : "#246B3C") : shade === 2 ? (P.isDark ? "#123042" : "#358A4F") : P.treeDark;
      const canopyMid = shade === 1 ? (P.isDark ? "#14384E" : "#34894D") : shade === 2 ? (P.isDark ? "#1B475F" : "#48AA63") : P.treeMid;

      // Ground contact shadow
      ctx.fillStyle = P.shadow;
      ctx.beginPath();
      ctx.ellipse(t.x + 2, t.y + 8, 16 * s, 8 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      // Trunk
      ctx.fillStyle = P.trunk;
      ctx.fillRect(t.x - 4 * s, t.y - 6 * s, 8 * s, 14 * s);

      // Layered pixel canopy
      ctx.fillStyle = canopyDark;
      ctx.fillRect(t.x - 16 * s + sway * 0.5, t.y - 22 * s, 32 * s, 18 * s);
      ctx.fillStyle = canopyMid;
      ctx.fillRect(t.x - 14 * s + sway * 0.8, t.y - 30 * s, 28 * s, 16 * s);
      ctx.fillStyle = P.treeLight;
      ctx.fillRect(t.x - 9 * s + sway, t.y - 36 * s, 18 * s, 10 * s);

      // Tiny accent blossoms / sunlit berries
      ctx.fillStyle = P.isDark ? rgba(this.accentBright, 0.72) : "rgba(255, 255, 255, 0.6)";
      ctx.fillRect(t.x - 7 * s + sway, t.y - 27 * s, 2, 2);
      ctx.fillRect(t.x + 6 * s + sway, t.y - 19 * s, 2, 2);
    }

    drawBench(ctx, P, bn) {
      ctx.fillStyle = P.shadow;
      if (bn.orient === "h") {
        ctx.fillRect(bn.x + 2, bn.y + 4, 30, 10);
        ctx.fillStyle = P.benchEdge;
        ctx.fillRect(bn.x, bn.y, 30, 10);
        ctx.fillStyle = P.bench;
        ctx.fillRect(bn.x + 1, bn.y + 1, 28, 4);
        ctx.fillRect(bn.x + 1, bn.y + 6, 28, 3);
      } else {
        ctx.fillRect(bn.x + 2, bn.y + 4, 10, 28);
        ctx.fillStyle = P.benchEdge;
        ctx.fillRect(bn.x, bn.y, 10, 28);
        ctx.fillStyle = P.bench;
        ctx.fillRect(bn.x + 1, bn.y + 1, 4, 26);
        ctx.fillRect(bn.x + 6, bn.y + 1, 3, 26);
      }
    }

    drawServerLamp(ctx, P, lm) {
      const pulse = 0.55 + 0.45 * Math.sin(this.time * 3.5 + lm.phase);
      // Light pool on ground in Dark Mode
      if (P.isDark) {
        const g = ctx.createRadialGradient(lm.x, lm.y, 2, lm.x, lm.y, 28);
        g.addColorStop(0, rgba(this.accentRgb, 0.25 + pulse * 0.1));
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(lm.x, lm.y, 28, 0, Math.PI * 2);
        ctx.fill();
      }

      // Post
      ctx.fillStyle = P.isDark ? "#334155" : "#475569";
      ctx.fillRect(lm.x - 2, lm.y - 20, 4, 22);
      // Glowing head cap (cycles rainbow during Konami Party Mode!)
      if (this.partyTimer > 0) {
        const hue = Math.round(((this.time * 180) + lm.phase * 95) % 360);
        const c = `hsl(${hue}, 95%, 60%)`;
        if (P.isDark) {
          ctx.fillStyle = `hsla(${hue}, 95%, 55%, 0.22)`;
          ctx.beginPath();
          ctx.arc(lm.x, lm.y, 32, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = c;
      } else {
        ctx.fillStyle = rgbStr(this.accentBright);
      }
      ctx.fillRect(lm.x - 4, lm.y - 23, 8, 5);
      // Tiny blinking server LED pip
      ctx.fillStyle = pulse > 0.65 ? "#22C55E" : "#0EA5E9";
      ctx.fillRect(lm.x - 1, lm.y - 10, 2, 2);
    }

    drawHoloSigns(ctx, P) {
      for (const h of this.holoSigns) {
        const bob = Math.sin(this.time * 2.5 + h.phase) * 3;
        const alpha = P.isDark ? 0.8 : 0.65;
        ctx.font = 'bold 7px "JetBrains Mono", monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = rgba(this.accentBright, alpha);
        ctx.fillText(h.text, Math.round(h.x), Math.round(h.y + bob));
      }
    }

    drawAmbientParticles(ctx, P) {
      for (const p of this.ambient) {
        const glow = 0.4 + 0.6 * Math.sin(this.time * 3 + p.phase);
        if (P.isDark) {
          ctx.fillStyle = rgba(this.accentBright, glow * 0.72);
        } else {
          ctx.fillStyle = `rgba(255, 255, 255, ${glow * 0.68})`;
        }
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
    }

    drawNpc(ctx, P, npc) {
      const x = Math.round(npc.x);
      const y = Math.round(npc.y);
      const step = Math.sin(npc.anim) * 1.6;

      // Shadow
      ctx.fillStyle = P.shadow;
      ctx.beginPath();
      ctx.ellipse(x, y + 5, 6, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Legs
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(x - 3, y - 1 + step * 0.5, 2, 5);
      ctx.fillRect(x + 1, y - 1 - step * 0.5, 2, 5);

      // Hoodie torso
      ctx.fillStyle = npc.hoodie;
      ctx.fillRect(x - 5, y - 9, 10, 9);

      // Head
      ctx.fillStyle = "#F5D0B5";
      ctx.fillRect(x - 4, y - 16, 8, 7);
      ctx.fillStyle = npc.hair;
      ctx.fillRect(x - 5, y - 17, 10, 3);

      // Occasional cute code/coffee thought bubble (staggered so the crowd feels clean)
      if (Math.sin(this.time * 0.9 + npc.base.x * 0.13 + npc.base.y * 0.07) > 0.72) {
        ctx.fillStyle = P.isDark ? "rgba(10,14,30,0.78)" : "rgba(255,255,255,0.84)";
        ctx.fillRect(x - 8, y - 28, 16, 9);
        ctx.font = 'bold 5.5px "JetBrains Mono", monospace';
        ctx.fillStyle = rgbStr(this.accentRgb);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(npc.bubble, x, y - 23);
      }
    }

    drawPlayer(ctx, P) {
      const p = this.player;
      const x = Math.round(p.x);
      const y = Math.round(p.y);
      const isWalk = p.state === "WALK";
      const leg = isWalk ? Math.sin(p.animTime) * 2.5 : 0;
      const bob = isWalk ? Math.abs(Math.cos(p.animTime)) * 1.5 : Math.sin(this.time * 3) * 0.5;

      // Ground shadow
      ctx.fillStyle = P.shadow;
      ctx.beginPath();
      ctx.ellipse(x, y + 6, 7.5, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tiny accent ground ring under player so they always pop clearly
      ctx.strokeStyle = rgba(this.accentBright, P.isDark ? 0.52 : 0.38);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(x, y + 6, 9, 4.8, 0, 0, Math.PI * 2);
      ctx.stroke();

      const py = y - bob;

      // Backpack (enhanced if Laptop Backpack accessory selected)
      const hasPack = this.avatar.accessory === "backpack";
      if (p.facing === "up" || hasPack) {
        ctx.fillStyle = "#1E293B";
        ctx.fillRect(x - 5, py - 10, 10, 9);
        ctx.fillStyle = rgbStr(this.accentBright);
        ctx.fillRect(x - 2, py - 6, 4, 2);
      }

      // Legs / Shoes
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(x - 4, py - 1 + leg * 0.6, 3, 6);
      ctx.fillRect(x + 1, py - 1 - leg * 0.6, 3, 6);
      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(x - 4, py + 4 + leg * 0.6, 3, 2);
      ctx.fillRect(x + 1, py + 4 - leg * 0.6, 3, 2);

      // Developer Hoodie Body (customizable color!)
      const hoodieHex = this.getHoodieHex();
      ctx.fillStyle = hoodieHex;
      ctx.fillRect(x - 6, py - 11, 12, 11);
      // Accent trim zipper stripe
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.fillRect(x - 1, py - 11, 2, 11);

      // Arms
      ctx.fillStyle = hoodieHex;
      ctx.fillRect(x - 8, py - 10 - leg * 0.4, 2, 7);
      ctx.fillRect(x + 6, py - 10 + leg * 0.4, 2, 7);

      // Head
      ctx.fillStyle = "#F4C9A8";
      ctx.fillRect(x - 5, py - 20, 10, 9);

      if (this.avatar.accessory === "hoodie-up") {
        // Cozy Hoodie-Up Mode shell!
        ctx.fillStyle = hoodieHex;
        ctx.fillRect(x - 6, py - 23, 12, 10);
        ctx.fillStyle = "#F4C9A8";
        ctx.fillRect(x - 4, py - 19, 8, 6);
      } else {
        // Hair
        ctx.fillStyle = "#1E1B2E";
        ctx.fillRect(x - 6, py - 22, 12, 4);
        if (p.facing === "up") {
          ctx.fillRect(x - 5, py - 19, 10, 6);
        }
        // Headphones!
        ctx.fillStyle = rgbStr(this.accentBright);
        ctx.fillRect(x - 6, py - 17, 2, 4);
        ctx.fillRect(x + 4, py - 17, 2, 4);
        ctx.fillRect(x - 5, py - 23, 10, 1.5);
      }

      // Eyes or Sunglasses!
      if (p.facing !== "up") {
        if (this.avatar.accessory === "sunglasses") {
          ctx.fillStyle = "#090D16";
          ctx.fillRect(x - 4, py - 16, 8, 3);
          ctx.fillStyle = rgbStr(this.accentBright);
          ctx.fillRect(x - 3, py - 16, 2, 1);
          ctx.fillRect(x + 1, py - 16, 2, 1);
        } else {
          ctx.fillStyle = "#0F172A";
          const exOff = p.facing === "left" ? -2 : p.facing === "right" ? 2 : 0;
          const eh = p.blinking ? 1 : 2;
          ctx.fillRect(x - 3 + exOff, py - 15, 2, eh);
          ctx.fillRect(x + 1 + exOff, py - 15, 2, eh);
        }
      }

      // Glowing Golden Pixel Crown when all 4/4 Passport badges are unlocked!
      if (this.hasCrown) {
        const cbob = Math.sin(this.time * 4) * 0.8;
        const cy = py - 28 + cbob;
        ctx.fillStyle = "#FACC15";
        ctx.fillRect(x - 5, cy + 2, 10, 3);
        ctx.fillRect(x - 5, cy - 1, 2, 3);
        ctx.fillRect(x - 1, cy - 2, 2, 4);
        ctx.fillRect(x + 3, cy - 1, 2, 3);
        ctx.fillStyle = "#FEF08A";
        ctx.fillRect(x - 1, cy - 1, 2, 2);
      }
    }

    drawInteractable(ctx, P, it) {
      const { x, y, w, h } = it;
      const isNear = this.nearbyInteractable && this.nearbyInteractable.id === it.id;

      ctx.fillStyle = P.shadow;
      ctx.fillRect(x + 2, y + 10, w, h - 6);

      if (it.kind === "partner-booth") {
        // React Kolkata glowing mini-booth outside OpenVerse Arena
        ctx.fillStyle = "#082F49";
        ctx.fillRect(x, y + 10, w, h - 10);
        ctx.fillStyle = "#0284C7";
        ctx.fillRect(x + 2, y + 12, w - 4, h - 14);
        ctx.fillStyle = "#38BDF8";
        ctx.fillRect(x - 2, y + 6, w + 4, 8);
        ctx.fillStyle = "#060B18";
        ctx.fillRect(x + 6, y + 18, w - 12, 12);

        // Orbiting React-atom particles floating around booth!
        const cx = x + w / 2;
        const cy = y - 4 + Math.sin(this.time * 2.5) * 2;
        ctx.strokeStyle = "#38BDF8";
        ctx.lineWidth = 1;
        for (let i = 0; i < 3; i++) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate((i * Math.PI) / 3 + this.time * 0.9);
          ctx.beginPath();
          ctx.ellipse(0, 0, 12, 4.5, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        ctx.fillStyle = "#7DD3FC";
        ctx.fillRect(cx - 2, cy - 2, 4, 4);

        this.drawSignPlate(ctx, P, cx, y - 16, "REACT KOLKATA", isNear);
      } else if (it.kind === "chai") {
        // Cozy Chai / Coffee Stall with warm awning & teapot!
        ctx.fillStyle = "#5B3423";
        ctx.fillRect(x, y + 12, w, h - 12);
        ctx.fillStyle = "#7C4A2D";
        ctx.fillRect(x + 3, y + 15, w - 6, h - 18);
        // Striped chai awning
        for (let i = 0; i < 7; i++) {
          ctx.fillStyle = i % 2 === 0 ? "#D97706" : "#FEF3C7";
          ctx.fillRect(x - 2 + i * 8.5, y + 4, 8.5, 9);
        }
        // Counter cups & steaming kettle
        ctx.fillStyle = "#F8FAFC";
        ctx.fillRect(x + 12, y + 14, 5, 5);
        ctx.fillRect(x + 22, y + 14, 5, 5);
        ctx.fillStyle = "#F59E0B";
        ctx.fillRect(x + 34, y + 12, 10, 7); // Kettle

        this.drawSignPlate(ctx, P, x + w / 2, y - 6, "CHAI STALL ☕", isNear);
      } else if (it.kind === "terminal") {
        // Retro glowing CLI Arcade Cabinet!
        ctx.fillStyle = "#0F172A";
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = rgbStr(this.accentRgb);
        ctx.fillRect(x + 1, y + 1, w - 2, 4);
        ctx.fillRect(x + 1, y + 6, 2, h - 8);
        ctx.fillRect(x + w - 3, y + 6, 2, h - 8);
        // Pulsing CRT screen
        const flick = Math.sin(this.time * 6) > -0.2;
        ctx.fillStyle = flick ? "#064E3B" : "#022C22";
        ctx.fillRect(x + 5, y + 8, w - 10, 13);
        ctx.font = 'bold 7px "JetBrains Mono", monospace';
        ctx.fillStyle = "#4ADE80";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(">_", x + w / 2, y + 14.5);
        // Joystick deck
        ctx.fillStyle = "#1E293B";
        ctx.fillRect(x + 3, y + 23, w - 6, 4);
        ctx.fillStyle = "#F43F5E";
        ctx.fillRect(x + 8, y + 21, 3, 3);

        this.drawSignPlate(ctx, P, x + w / 2, y - 9, "TERMINAL", isNear);
      } else if (it.kind === "wall") {
        // Glowing Brick Builders' Wall (Guestbook)
        ctx.fillStyle = P.isDark ? "#3B1D2A" : "#9F4D3F";
        ctx.fillRect(x, y + 6, w, h - 6);
        ctx.fillStyle = P.isDark ? "#5A2B3F" : "#C46B5A";
        for (let row = 0; row < 4; row++) {
          const offset = (row % 2) * 5;
          for (let bx = 2; bx < w - 6; bx += 11) {
            ctx.fillRect(x + bx + (offset % 6), y + 9 + row * 6, 9, 4);
          }
        }
        // Colorful sticky notes pinned to the wall!
        ctx.fillStyle = "#FDE047"; ctx.fillRect(x + 8, y + 12, 8, 8);
        ctx.fillStyle = "#38BDF8"; ctx.fillRect(x + 22, y + 16, 8, 8);
        ctx.fillStyle = "#4ADE80"; ctx.fillRect(x + 36, y + 11, 8, 8);
        ctx.fillStyle = "#F472B6"; ctx.fillRect(x + 49, y + 17, 8, 8);
        ctx.strokeStyle = rgbStr(this.accentBright);
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 6.5, w - 1, h - 7);
        this.drawSignPlate(ctx, P, x + w / 2, y - 5, "BUILDERS' WALL", isNear);
      } else if (it.kind === "wardrobe") {
        // Spawn-Point Wardrobe / Avatar Customizer Kiosk
        ctx.fillStyle = "#1E293B";
        ctx.fillRect(x, y + 4, w, h - 4);
        ctx.fillStyle = rgbStr(this.accentRgb);
        ctx.fillRect(x + 2, y + 6, w - 4, 6);
        // Glass mirror display with mini hoodie icon
        ctx.fillStyle = "#0F172A";
        ctx.fillRect(x + 4, y + 14, w - 8, 16);
        ctx.fillStyle = this.getHoodieHex();
        ctx.fillRect(x + 11, y + 18, 10, 9);
        ctx.fillRect(x + 9, y + 18, 2, 5);
        ctx.fillRect(x + 21, y + 18, 2, 5);
        this.drawSignPlate(ctx, P, x + w / 2, y - 5, "WARDROBE", isNear);
      } else if (it.kind === "boombox") {
        // Retro Lo-Fi Boombox / Cassette Deck beside the Chai Stall
        const beat = this.boomboxOn ? Math.sin(this.time * 16) * 0.8 : 0;
        ctx.fillStyle = "#1E293B";
        ctx.fillRect(x, y + 3, w, h - 3);
        ctx.fillStyle = "#475569";
        ctx.fillRect(x + 4, y, w - 8, 4); // Carry handle
        // Dual speaker cones
        const r = 4 + (beat > 0 ? 0.6 : 0);
        ctx.fillStyle = "#090D16";
        ctx.beginPath(); ctx.arc(x + 5, y + 10, r, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(x + w - 5, y + 10, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = this.boomboxOn ? rgbStr(this.accentBright) : "#64748B";
        ctx.fillRect(x + 8, y + 8, 6, 4); // Tape window
        this.drawSignPlate(ctx, P, x + w / 2, y - 6, this.boomboxOn ? "LO-FI ON ♪" : "BOOMBOX", isNear);
      }

      if (isNear) {
        ctx.strokeStyle = rgbStr(this.accentBright);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
      }
    }

    drawCoreNpc(ctx, P, npc) {
      const x = Math.round(npc.x);
      const y = Math.round(npc.y);
      const bob = Math.sin(this.time * 3 + x) * 0.8;
      const isNear = this.nearbyNpc && this.nearbyNpc.id === npc.id;

      ctx.fillStyle = P.shadow;
      ctx.beginPath();
      ctx.ellipse(x, y + 5, 7, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Glowing ring beneath core team NPC
      ctx.strokeStyle = rgba(this.accentBright, isNear ? 0.95 : 0.45);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(x, y + 5, 8.5, 4.4, 0, 0, Math.PI * 2);
      ctx.stroke();

      const py = y - bob;
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(x - 4, py - 1, 3, 5);
      ctx.fillRect(x + 1, py - 1, 3, 5);

      // Blazer / Hoodie
      ctx.fillStyle = npc.hoodie;
      ctx.fillRect(x - 6, py - 11, 12, 11);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x - 1, py - 11, 2, 7);

      // Head & Hair
      ctx.fillStyle = "#F5D0B5";
      ctx.fillRect(x - 5, py - 19, 10, 8);
      ctx.fillStyle = npc.hair;
      ctx.fillRect(x - 6, py - 21, 12, 4);
      // Eyes
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(x - 3, py - 15, 2, 2);
      ctx.fillRect(x + 1, py - 15, 2, 2);

      // Name plate
      this.drawSignPlate(ctx, P, x, py - 28, npc.shortLabel, isNear);
    }

    drawLiveBillboard(ctx, P) {
      const bb = this.billboard;
      // Slim twin side neon support poles (player walks right under!)
      ctx.fillStyle = P.roofDark;
      ctx.fillRect(bb.x, bb.y + bb.h - 2, 4, 24);
      ctx.fillRect(bb.x + bb.w - 4, bb.y + bb.h - 2, 4, 24);
      ctx.fillStyle = rgbStr(this.accentRgb);
      ctx.fillRect(bb.x + 1, bb.y + bb.h, 2, 18);
      ctx.fillRect(bb.x + bb.w - 3, bb.y + bb.h, 2, 18);

      // Billboard LED frame
      ctx.fillStyle = "#060B18";
      ctx.fillRect(bb.x, bb.y, bb.w, bb.h);
      ctx.strokeStyle = rgbStr(this.accentBright);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bb.x + 0.5, bb.y + 0.5, bb.w - 1, bb.h - 1);

      ctx.save();
      ctx.beginPath();
      ctx.rect(bb.x + 3, bb.y + 2, bb.w - 6, bb.h - 4);
      ctx.clip();

      // Dynamic Mode 1: Live DD : HH : MM Countdown when NEXT_EVENT_DATE is configured
      let showedCountdown = false;
      if (NEXT_EVENT_DATE) {
        const diff = new Date(NEXT_EVENT_DATE).getTime() - Date.now();
        if (diff > 0) {
          showedCountdown = true;
          const totalMin = Math.floor(diff / 60000);
          const dd = String(Math.floor(totalMin / 1440)).padStart(2, "0");
          const hh = String(Math.floor((totalMin % 1440) / 60)).padStart(2, "0");
          const mm = String(totalMin % 60).padStart(2, "0");
          ctx.font = 'bold 9px "JetBrains Mono", monospace';
          ctx.fillStyle = rgbStr(this.accentBright);
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(`NEXT EVENT  ${dd} : ${hh} : ${mm}`, bb.x + bb.w / 2, bb.y + bb.h / 2 + 0.5);
        }
      }

      // Dynamic Mode 2: Automatic Glowing Marquee Fallback
      if (!showedCountdown) {
        ctx.font = 'bold 8px "JetBrains Mono", monospace';
        ctx.fillStyle = rgbStr(this.accentBright);
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        const tw = ctx.measureText(bb.text).width;
        const offset = (this.time * 36) % tw;
        ctx.fillText(bb.text + bb.text, bb.x + 6 - offset, bb.y + bb.h / 2 + 0.5);
      }
      ctx.restore();
    }

    /* ===================== WALKABLE MINI INTERIOR ROOMS ===================== */
    drawInterior(ctx, P, bw, bh) {
      ctx.fillStyle = P.isDark ? "#050712" : "#1E293B";
      ctx.fillRect(0, 0, bw, bh);

      const rw = this.roomW;
      const rh = this.roomH;
      const ox = Math.floor((bw - rw) / 2);
      const oy = Math.floor((bh - rh) / 2);

      ctx.save();
      ctx.translate(ox, oy);

      // Room walls & floor
      ctx.fillStyle = P.isDark ? "#1E1F42" : "#F5F0E6";
      ctx.fillRect(0, 0, rw, rh);
      ctx.fillStyle = P.isDark ? "#2D2C5C" : "#D6CEC0";
      ctx.fillRect(0, 0, rw, 64);
      ctx.fillStyle = rgbStr(this.accentRgb);
      ctx.fillRect(0, 62, rw, 3);
      ctx.strokeStyle = rgbStr(this.accentBright);
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, rw - 2, rh - 2);

      // Subtle floor tile grid
      ctx.fillStyle = P.isDark ? "rgba(255,255,255,0.04)" : "rgba(15,23,42,0.05)";
      for (let gx = 16; gx < rw; gx += 24) ctx.fillRect(gx, 66, 1, rh - 66);
      for (let gy = 80; gy < rh; gy += 24) ctx.fillRect(0, gy, rw, 1);

      if (this.scene === "interior-events") {
        // Grand neon stage screen: OpenVerse National Hackathon
        ctx.fillStyle = "#08061C";
        ctx.fillRect(70, 12, 220, 42);
        ctx.strokeStyle = "#A855F7";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(70, 12, 220, 42);
        ctx.font = 'bold 8px "JetBrains Mono", monospace';
        ctx.fillStyle = "#22D3EE";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("OPENVERSE NATIONAL HACKATHON", 180, 29);
        ctx.font = 'bold 6px "JetBrains Mono", monospace';
        ctx.fillStyle = "#F472B6";
        ctx.fillText("PRESS [SPACE] AT STAGE / TROPHY FOR EVENTS", 180, 43);

        // Trophy cabinet / info terminal (right)
        ctx.fillStyle = "#1E293B";
        ctx.fillRect(298, 72, 34, 24);
        ctx.fillStyle = "#FACC15";
        ctx.fillRect(310, 76, 10, 8);
        ctx.fillRect(313, 84, 4, 5);
        this.drawSignPlate(ctx, P, 315, 66, "EVENTS INFO", false);

        // Rows of glowing hackathon tables with tiny laptops
        for (const ty of [118, 162]) {
          for (const tx of [48, 214]) {
            ctx.fillStyle = P.isDark ? "#312E81" : "#CBD5E1";
            ctx.fillRect(tx, ty, 98, 22);
            ctx.fillStyle = rgbStr(this.accentRgb);
            ctx.fillRect(tx, ty, 98, 2);
            for (let l = 0; l < 3; l++) {
              ctx.fillStyle = "#0F172A";
              ctx.fillRect(tx + 12 + l * 30, ty + 6, 14, 9);
              ctx.fillStyle = "#38BDF8";
              ctx.fillRect(tx + 14 + l * 30, ty + 8, 10, 5);
            }
          }
        }
      } else {
        // About HQ Cozy Developer Lounge
        // Glowing whiteboard
        ctx.fillStyle = "#F8FAFC";
        ctx.fillRect(112, 14, 136, 38);
        ctx.strokeStyle = rgbStr(this.accentBright);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(112, 14, 136, 38);
        ctx.font = 'bold 7.5px "JetBrains Mono", monospace';
        ctx.fillStyle = "#1E293B";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("CODE • COLLABORATE • CONQUER", 180, 29);
        ctx.font = 'bold 6px "JetBrains Mono", monospace';
        ctx.fillStyle = "#2563EB";
        ctx.fillText("ABOUT HQ — HACK COMMUNITY", 180, 42);

        // Beanbags
        for (const [bx, by, col] of [[52, 140, "#F43F5E"], [88, 168, "#8B5CF6"], [286, 142, "#10B981"], [252, 172, "#F59E0B"]]) {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.ellipse(bx, by, 16, 11, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,0.22)";
          ctx.beginPath();
          ctx.ellipse(bx - 4, by - 3, 6, 4, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Potted corner plants
        for (const px of [18, 326]) {
          ctx.fillStyle = "#9A3412";
          ctx.fillRect(px, 78, 14, 10);
          ctx.fillStyle = "#22C55E";
          ctx.fillRect(px - 2, 68, 18, 12);
        }

        // Interactive Ishika & Ritam spots inside lounge!
        const spots = [
          { x: 112, y: 102, name: "ISHIKA", col: "#F43F5E" },
          { x: 248, y: 102, name: "RITAM", col: "#06B6D4" },
        ];
        for (const sp of spots) {
          ctx.fillStyle = sp.col;
          ctx.fillRect(sp.x - 6, sp.y - 11, 12, 11);
          ctx.fillStyle = "#F5D0B5";
          ctx.fillRect(sp.x - 5, sp.y - 19, 10, 8);
          ctx.fillStyle = "#0F172A";
          ctx.fillRect(sp.x - 6, sp.y - 21, 12, 4);
          this.drawSignPlate(ctx, P, sp.x, sp.y - 28, sp.name, false);
        }
      }

      // Glowing EXIT mat at bottom center
      ctx.fillStyle = rgba(this.accentRgb, 0.35);
      ctx.fillRect(rw / 2 - 30, rh - 24, 60, 18);
      ctx.strokeStyle = rgbStr(this.accentBright);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(rw / 2 - 30, rh - 24, 60, 18);
      ctx.font = 'bold 7px "JetBrains Mono", monospace';
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("EXIT ▼", rw / 2, rh - 14.5);

      // Draw player avatar inside the room (with crown & customizations!)
      const saved = { x: this.player.x, y: this.player.y, facing: this.player.facing, state: this.player.state, animTime: this.player.animTime };
      this.player.x = this.roomPlayer.x;
      this.player.y = this.roomPlayer.y;
      this.player.facing = this.roomPlayer.facing;
      this.player.state = this.roomPlayer.state;
      this.player.animTime = this.roomPlayer.animTime;
      this.drawPlayer(ctx, P);
      this.player.x = saved.x;
      this.player.y = saved.y;
      this.player.facing = saved.facing;
      this.player.state = saved.state;
      this.player.animTime = saved.animTime;

      ctx.restore();
    }

    drawPromptAt(ctx, P, cx, cy, label) {
      const prefix = this.isTouch ? "[TAP A]" : "[SPACE]";
      const text = `${prefix} ${label}`;
      ctx.font = 'bold 8px "JetBrains Mono", monospace';
      const tw = ctx.measureText(text).width;
      const pw = Math.ceil(tw + 16);
      const ph = 18;
      const bob = Math.sin(this.time * 5.2) * 2.5;
      const x = Math.round(cx - pw / 2);
      const y = Math.round(cy + bob - ph / 2);

      ctx.fillStyle = P.isDark ? "rgba(8, 12, 28, 0.94)" : "rgba(255, 255, 255, 0.96)";
      ctx.fillRect(x, y, pw, ph);
      ctx.strokeStyle = rgbStr(this.accentBright);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, pw, ph);

      ctx.fillStyle = rgbStr(this.accentBright);
      ctx.fillRect(Math.round(cx) - 2, y + ph, 4, 3);

      ctx.fillStyle = P.text;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, Math.round(cx), Math.round(cy + bob + 0.5));
    }

    drawPromptBubble(ctx, P, b) {
      this.drawPromptAt(ctx, P, b.x + b.w / 2, b.y - 24, b.prompt);
    }

    drawMinimap(P) {
      if (!this.mctx || !this.minimapCanvas) return;
      const m = this.mctx;
      const mw = this.minimapCanvas.width;
      const mh = this.minimapCanvas.height;
      const sx = mw / WORLD_W;
      const sy = mh / WORLD_H;

      m.fillStyle = P.isDark ? "rgba(6, 12, 26, 0.96)" : "rgba(218, 232, 214, 0.96)";
      m.fillRect(0, 0, mw, mh);

      // Subtle radar grid rings
      m.strokeStyle = rgba(this.accentRgb, 0.16);
      m.lineWidth = 1;
      for (const frac of [0.22, 0.42]) {
        m.beginPath();
        m.arc(mw / 2, mh / 2, mw * frac, 0, Math.PI * 2);
        m.stroke();
      }

      // Sweeping radar cone
      const ang = (this.time * 1.4) % (Math.PI * 2);
      m.save();
      m.translate(mw / 2, mh / 2);
      m.rotate(ang);
      m.strokeStyle = rgba(this.accentBright, 0.55);
      m.lineWidth = 1.5;
      m.beginPath();
      m.moveTo(0, 0);
      m.lineTo(mw * 0.48, 0);
      m.stroke();
      m.restore();

      // Roads
      m.fillStyle = P.isDark ? "#202D4F" : "#DFD8CA";
      m.fillRect(488 * sx, 250 * sy, 48 * sx, 450 * sy);
      m.fillRect(184 * sx, 370 * sy, 638 * sx, 44 * sy);

      // Plaza fountain dot
      m.fillStyle = rgbStr(this.accentBright);
      m.beginPath();
      m.arc(this.fountain.x * sx, this.fountain.y * sy, 3.2, 0, Math.PI * 2);
      m.fill();

      // Clickable glowing building dots + short labels
      m.font = 'bold 6px "JetBrains Mono", monospace';
      m.textAlign = "center";
      for (const b of this.buildings) {
        const bx = (b.x + b.w / 2) * sx;
        const by = (b.y + b.h / 2) * sy;
        const active = this.nearbyBuilding && this.nearbyBuilding.id === b.id;
        const pulse = active ? 5.2 : 3.8 + Math.sin(this.time * 4 + bx) * 0.6;
        m.fillStyle = rgba(this.accentBright, 0.28);
        m.beginPath();
        m.arc(bx, by, pulse + 2.5, 0, Math.PI * 2);
        m.fill();
        m.fillStyle = active ? "#FFFFFF" : rgbStr(this.accentRgb);
        m.beginPath();
        m.arc(bx, by, pulse, 0, Math.PI * 2);
        m.fill();
        m.fillStyle = P.isDark ? "#E2E8F0" : "#0F172A";
        m.fillText(b.shortLabel, bx, by - 7);
      }

      // Pulsing directional arrow tracking player's live position!
      const px = this.player.x * sx;
      const py = this.player.y * sy;
      let rot = -Math.PI / 2;
      if (this.player.facing === "down") rot = Math.PI / 2;
      else if (this.player.facing === "left") rot = Math.PI;
      else if (this.player.facing === "right") rot = 0;

      m.save();
      m.translate(px, py);
      m.rotate(rot);
      m.fillStyle = "#FFFFFF";
      m.strokeStyle = rgbStr(this.accentRgb);
      m.lineWidth = 1.2;
      m.beginPath();
      m.moveTo(5.5, 0);
      m.lineTo(-4, -3.8);
      m.lineTo(-2, 0);
      m.lineTo(-4, 3.8);
      m.closePath();
      m.fill();
      m.stroke();
      m.restore();
    }

    getDebugInfo() {
      return {
        fps: this.fps,
        px: Math.round(this.player.x),
        py: Math.round(this.player.y),
        cx: Math.round(this.camX),
        cy: Math.round(this.camY),
        state: this.player.state,
        tx: Math.floor(this.player.x / TILE),
        ty: Math.floor(this.player.y / TILE),
        zone: this.getZoneName(),
        theme: this.theme,
        accent: this.accentHex,
      };
    }

    loop(ts) {
      if (!this.lastTs) this.lastTs = ts;
      const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
      this.lastTs = ts;

      this.fpsAccum += dt;
      this.fpsFrames += 1;
      if (this.fpsAccum >= 0.4) {
        this.fps = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }

      this.update(dt);
      this.draw();

      if (this.callbacks.onFrame) {
        this.callbacks.onFrame(this.getDebugInfo());
      }

      requestAnimationFrame(this._loop);
    }
  }

  window.HackverseEngine = HackverseEngine;
})();
