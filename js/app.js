/* ==========================================================================
   HACKVERSE TOWN — Application Controller
   Handles HUD, Start Screen, Dual-Mode Toggle (Playable World | Classic View),
   Glassmorphic Modals, Custom Events (+ Add Event), Core NPC Speech Dialogs,
   CLI Terminal + Matrix Rain, Spring-Physics Pull-Cord, Audio, & F3 Debug.
   ========================================================================== */

(function () {
  "use strict";

  const STORAGE_THEME = "hackverse_theme";
  const STORAGE_ACCENT = "hackverse_accent";
  const STORAGE_EVENTS = "hackverse_custom_events";
  const STORAGE_WINNERS = "hackverse_event_winners";
  const STORAGE_WALL = "hackverse_builders_wall";
  const STORAGE_AVATAR = "hackverse_avatar";

  const DEFAULT_WALL_NOTES = [
    {
      author: "Ishika Pandey",
      sticker: "🚀",
      note: "Welcome to Hackverse Town! Ship something bold this season.",
    },
    {
      author: "Ritam Pal",
      sticker: "⚡",
      note: "First time here? Grab a chai & check out the terminal easter egg!",
    },
    {
      author: "Hack Community",
      sticker: "💻",
      note: "Code. Collaborate. Conquer. Leave your mark on the wall!",
    },
  ];

  const MODAL_META = {
    about: {
      eyebrow: "BUILDING 01 · ABOUT HQ",
      title: "Built by builders, for builders.",
    },
    events: {
      eyebrow: "BUILDING 02 · EVENTS",
      title: "Hackathons & Live Build Sprints",
    },
    partners: {
      eyebrow: "BUILDING 03 · PARTNERS HALL",
      title: "Communities & Collaborators",
    },
    contact: {
      eyebrow: "BUILDING 04 · CONTACT DESK",
      title: "Let's Build Something Together",
    },
    notice: {
      eyebrow: "SOUTH GATE · NOTICE BOARD",
      title: "Upcoming Drops & Open Calls",
    },
    terminal: {
      eyebrow: "EASTER EGG · ARCADE TERMINAL",
      title: "Hackverse CLI v2.0",
    },
    wall: {
      eyebrow: "PLAZA · BUILDERS' WALL",
      title: "Community Guestbook",
    },
    wardrobe: {
      eyebrow: "SPAWN KIOSK · WARDROBE",
      title: "Customize Your Builder",
    },
    passport: {
      eyebrow: "COLLECTIBLE · PASSPORT",
      title: "Hackverse Passport",
    },
  };

  const STORAGE_PASSPORT = "hackverse_passport";
  const PASSPORT_BADGES = [
    { id: "hacker", icon: "🏆", name: "Hacker Badge", desc: "Visit OpenVerse Arena (Events)" },
    { id: "caffeine", icon: "☕", name: "Caffeine Fueled", desc: "Interact with the Chai Stall" },
    { id: "cat", icon: "🐾", name: "Friend of the Town", desc: "Pet the Town Cat" },
    { id: "cli", icon: "💻", name: "CLI Wizard", desc: "Open the Terminal Arcade Cabinet" },
  ];

  /* -------------------- Color Utilities -------------------- */
  function normalizeHex(hex) {
    if (!hex) return null;
    let h = String(hex).trim().replace(/^#/, "");
    if (/^[0-9a-fA-F]{3}$/.test(h)) {
      h = h.split("").map((c) => c + c).join("");
    }
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
    return "#" + h.toUpperCase();
  }

  function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        case b: h = (r - g) / d + 4; break;
      }
      h /= 6;
    }
    return { h, s, l };
  }

  function hslToRgb(h, s, l) {
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    let r, g, b;
    if (s === 0) {
      r = g = b = l;
    } else {
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1 / 3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1 / 3);
    }
    return {
      r: Math.round(r * 255),
      g: Math.round(g * 255),
      b: Math.round(b * 255),
    };
  }

  function rgbToHex(rgb) {
    return (
      "#" +
      [rgb.r, rgb.g, rgb.b]
        .map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase()
    );
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeEventUrl(raw) {
    let u = String(raw || "").trim();
    if (!u) return null;
    if (!/^https?:\/\//i.test(u)) u = "https://" + u;
    try {
      const parsed = new URL(u);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
      return parsed.href;
    } catch (_) {
      return null;
    }
  }

  /* -------------------- DOM Refs -------------------- */
  const root = document.documentElement;
  const gameCanvas = document.getElementById("gameCanvas");
  const minimapCanvas = document.getElementById("minimapCanvas");
  const matrixCanvas = document.getElementById("matrixCanvas");
  const matrixExitBtn = document.getElementById("matrixExitBtn");

  const startScreen = document.getElementById("startScreen");
  const enterBtn = document.getElementById("enterBtn");
  const enterClassicBtn = document.getElementById("enterClassicBtn");
  const navHomeBtn = document.getElementById("navHomeBtn");

  const modeWorldBtn = document.getElementById("modeWorldBtn");
  const modeClassicBtn = document.getElementById("modeClassicBtn");
  const classicView = document.getElementById("classicView");
  const classicToWorldBtn = document.getElementById("classicToWorldBtn");
  const classicTerminalBtn = document.getElementById("classicTerminalBtn");

  const modalBackdrop = document.getElementById("modalBackdrop");
  const modalEyebrow = document.getElementById("modalEyebrow");
  const modalTitle = document.getElementById("modalTitle");
  const modalBody = document.getElementById("modalBody");
  const modalCloseBtn = document.getElementById("modalCloseBtn");

  const npcDialog = document.getElementById("npcDialog");
  const npcDialogAvatar = document.getElementById("npcDialogAvatar");
  const npcDialogName = document.getElementById("npcDialogName");
  const npcDialogRole = document.getElementById("npcDialogRole");
  const npcDialogText = document.getElementById("npcDialogText");
  const npcViewCardBtn = document.getElementById("npcViewCardBtn");
  const npcCloseBtn = document.getElementById("npcCloseBtn");

  const toastContainer = document.getElementById("toastContainer");
  const audioToggle = document.getElementById("audioToggle");
  const audioIconOff = document.getElementById("audioIconOff");
  const audioIconOn = document.getElementById("audioIconOn");

  const debugOverlay = document.getElementById("debugOverlay");
  const debugToggleBtn = document.getElementById("debugToggleBtn");
  const minimapZone = document.getElementById("minimapZone");
  const dbgFps = document.getElementById("dbgFps");
  const dbgPlayer = document.getElementById("dbgPlayer");
  const dbgCam = document.getElementById("dbgCam");
  const dbgState = document.getElementById("dbgState");
  const dbgTile = document.getElementById("dbgTile");
  const dbgZone = document.getElementById("dbgZone");
  const dbgTheme = document.getElementById("dbgTheme");
  const dbgAccent = document.getElementById("dbgAccent");

  const touchActionBtn = document.getElementById("touchActionBtn");
  const touchActionLabel = document.getElementById("touchActionLabel");

  // Pull-cord & accent picker
  const cordPivot = document.getElementById("cordPivot");
  const cordPath = document.getElementById("cordPath");
  const cordCore = document.getElementById("cordCore");
  const cordHandle = document.getElementById("cordHandle");
  const cordHitBtn = document.getElementById("cordHitBtn");
  const cordIconMoon = document.getElementById("cordIconMoon");
  const cordIconSun = document.getElementById("cordIconSun");
  const paletteToggleBtn = document.getElementById("paletteToggleBtn");
  const accentPicker = document.getElementById("accentPicker");
  const closePickerBtn = document.getElementById("closePickerBtn");
  const customColorPicker = document.getElementById("customColorPicker");
  const customHexInput = document.getElementById("customHexInput");
  const applyHexBtn = document.getElementById("applyHexBtn");

  /* -------------------- State -------------------- */
  let currentTheme = "dark";
  let currentAccent = "#2563EB";
  let viewMode = "world"; // "world" | "classic"
  let activeModalId = null;
  let activeNpc = null;
  let debugVisible = false;
  let pickerOpen = false;
  let lastDebugTick = 0;
  let customEvents = loadCustomEvents();
  let matrixTimer = null;

  /* -------------------- Custom Events Persistence -------------------- */
  function loadCustomEvents() {
    try {
      const raw = localStorage.getItem(STORAGE_EVENTS);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveCustomEvents() {
    try {
      localStorage.setItem(STORAGE_EVENTS, JSON.stringify(customEvents));
    } catch (_) {}
  }

  /* -------------------- Toast -------------------- */
  function showToast(msg) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    toastContainer.appendChild(el);
    setTimeout(() => {
      el.classList.add("leaving");
      setTimeout(() => el.remove(), 240);
    }, 2450);
  }

  /* -------------------- Initialize Canvas Engine -------------------- */
  const weatherToggleBtn = document.getElementById("weatherToggleBtn");
  const weatherIcon = document.getElementById("weatherIcon");
  const weatherLabel = document.getElementById("weatherLabel");
  const bugCounterChip = document.getElementById("bugCounterChip");
  const bugCounterText = document.getElementById("bugCounterText");
  const minimapWrap = document.getElementById("minimapWrap");
  const radarToggleBtn = document.getElementById("radarToggleBtn");
  const warpFlash = document.getElementById("warpFlash");

  let weatherMode = "clear";
  let wallNotes = loadWallNotes();
  let avatarState = loadAvatarState();

  function loadWallNotes() {
    try {
      const raw = localStorage.getItem(STORAGE_WALL);
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : [...DEFAULT_WALL_NOTES];
    } catch (_) {
      return [...DEFAULT_WALL_NOTES];
    }
  }

  function saveWallNotes() {
    try { localStorage.setItem(STORAGE_WALL, JSON.stringify(wallNotes)); } catch (_) {}
  }

  function loadAvatarState() {
    try {
      const raw = localStorage.getItem(STORAGE_AVATAR);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === "object") {
        return {
          hoodieColor: parsed.hoodieColor || "#2563EB",
          syncAccent: typeof parsed.syncAccent === "boolean" ? parsed.syncAccent : true,
          accessory: parsed.accessory || "backpack",
        };
      }
    } catch (_) {}
    return { hoodieColor: "#2563EB", syncAccent: true, accessory: "backpack" };
  }

  function saveAvatarState() {
    try { localStorage.setItem(STORAGE_AVATAR, JSON.stringify(avatarState)); } catch (_) {}
  }

  function triggerWarpFlash() {
    if (!warpFlash) return;
    warpFlash.classList.add("active");
    setTimeout(() => warpFlash.classList.remove("active"), 180);
  }

  const passportBtn = document.getElementById("passportBtn");
  const passportText = document.getElementById("passportText");
  const postcardBtn = document.getElementById("postcardBtn");
  const postcardOverlay = document.getElementById("postcardOverlay");
  const postcardDownloadBtn = document.getElementById("postcardDownloadBtn");
  const postcardCloseBtn = document.getElementById("postcardCloseBtn");

  let unlockedBadges = loadPassport();

  function loadPassport() {
    try {
      const raw = localStorage.getItem(STORAGE_PASSPORT);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function savePassport() {
    try { localStorage.setItem(STORAGE_PASSPORT, JSON.stringify(unlockedBadges)); } catch (_) {}
  }

  function updatePassportUI() {
    const count = unlockedBadges.length;
    if (passportText) passportText.textContent = `${count}/${PASSPORT_BADGES.length}`;
    if (passportBtn) passportBtn.classList.toggle("complete", count === PASSPORT_BADGES.length);
    engine.setHasCrown(count === PASSPORT_BADGES.length);
  }

  function unlockBadge(badgeId) {
    if (unlockedBadges.includes(badgeId)) return;
    const info = PASSPORT_BADGES.find((b) => b.id === badgeId);
    if (!info) return;
    unlockedBadges.push(badgeId);
    savePassport();
    updatePassportUI();
    showToast(`${info.icon} Badge Unlocked: ${info.name}! (${unlockedBadges.length}/4)`);
    if (window.HackAudio) window.HackAudio.playSuccess();
    if (unlockedBadges.length === PASSPORT_BADGES.length) {
      engine.spawnConfetti(110);
      setTimeout(() => showToast("👑 All 4 badges unlocked! Pixel Crown equipped!"), 650);
    }
  }

  const engine = new window.HackverseEngine(gameCanvas, minimapCanvas, {
    onOpenBuilding: (id, options) => openModal(id, options),
    onOpenModal: (id) => openModal(id),
    onOpenTerminal: () => openModal("terminal"),
    onTalkNpc: (npc) => showNpcDialog(npc),
    onChai: () => showToast("☕ +10 Caffeine! Ready to ship."),
    onBoomboxToggle: (on) => showToast(on ? "🎵 Lo-Fi Boombox ON!" : "🔇 Lo-Fi Boombox OFF"),
    onBadgeUnlock: unlockBadge,
    onWarpFlash: triggerWarpFlash,
    onBugUpdate: (fixed, total, done) => {
      bugCounterText.textContent = `Bugs Fixed: ${fixed}/${total}`;
      bugCounterChip.classList.toggle("complete", done);
      if (done) {
        showToast("🏆 Certified Debugger! All 3 bugs squashed!");
      }
    },
    onNearbyChange: (target) => {
      if (target) {
        touchActionBtn.classList.add("ready");
        touchActionLabel.textContent = target.shortLabel || "OPEN";
      } else {
        touchActionBtn.classList.remove("ready");
        touchActionLabel.textContent = "USE";
      }
    },
    onFrame: (info) => {
      const now = performance.now();
      if (now - lastDebugTick < 110) return;
      lastDebugTick = now;

      if (minimapZone) minimapZone.textContent = info.zone.toUpperCase();

      if (debugVisible) {
        dbgFps.textContent = String(info.fps);
        dbgPlayer.textContent = `${info.px}, ${info.py}`;
        dbgCam.textContent = `${info.cx}, ${info.cy}`;
        dbgState.textContent = info.state;
        dbgTile.textContent = `${info.tx}, ${info.ty}`;
        dbgZone.textContent = info.zone;
        dbgTheme.textContent = info.theme;
        dbgAccent.textContent = info.accent;
      }
    },
  });

  const isTouchDevice =
    window.matchMedia("(hover: none) and (pointer: coarse)").matches || window.innerWidth <= 820;
  engine.setTouchMode(isTouchDevice);

  /* -------------------- Theme & Dynamic Accent -------------------- */
  function applyTheme(theme, persist = true) {
    currentTheme = theme === "light" ? "light" : "dark";
    root.setAttribute("data-theme", currentTheme);
    engine.setTheme(currentTheme);

    cordIconMoon.style.opacity = currentTheme === "dark" ? "1" : "0";
    cordIconSun.style.opacity = currentTheme === "light" ? "1" : "0";

    document.querySelectorAll(".mode-pill").forEach((pill) => {
      pill.classList.toggle("active", pill.dataset.setTheme === currentTheme);
    });

    if (persist) {
      try { localStorage.setItem(STORAGE_THEME, currentTheme); } catch (_) {}
    }
  }

  function applyAccent(hex, persist = true) {
    const clean = normalizeHex(hex);
    if (!clean) return false;
    currentAccent = clean;
    const rgb = hexToRgb(clean);
    const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    const bright = hslToRgb(hsl.h, Math.min(1, hsl.s + 0.08), Math.min(0.76, hsl.l + 0.16));
    const secondary = hslToRgb((hsl.h + 0.11) % 1, Math.min(1, hsl.s + 0.06), Math.min(0.68, Math.max(0.45, hsl.l)));
    const luma = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255;
    const contrast = luma > 0.68 ? "#0F172A" : "#FFFFFF";

    root.style.setProperty("--accent", clean);
    root.style.setProperty("--accent-rgb", `${rgb.r}, ${rgb.g}, ${rgb.b}`);
    root.style.setProperty("--accent-bright", rgbToHex(bright));
    root.style.setProperty("--accent-bright-rgb", `${bright.r}, ${bright.g}, ${bright.b}`);
    root.style.setProperty("--accent-secondary", rgbToHex(secondary));
    root.style.setProperty("--accent-secondary-rgb", `${secondary.r}, ${secondary.g}, ${secondary.b}`);
    root.style.setProperty("--accent-contrast", contrast);

    engine.setAccent(clean);

    customColorPicker.value = clean;
    customHexInput.value = clean;

    document.querySelectorAll(".accent-swatch").forEach((sw) => {
      sw.classList.toggle("active", normalizeHex(sw.dataset.color) === clean);
    });

    if (persist) {
      try { localStorage.setItem(STORAGE_ACCENT, clean); } catch (_) {}
    }
    return true;
  }

  function setPickerOpen(flag) {
    pickerOpen = Boolean(flag);
    accentPicker.classList.toggle("open", pickerOpen);
    accentPicker.setAttribute("aria-hidden", String(!pickerOpen));
    paletteToggleBtn.setAttribute("aria-expanded", String(pickerOpen));
  }

  try {
    const savedTheme = localStorage.getItem(STORAGE_THEME);
    const savedAccent = localStorage.getItem(STORAGE_ACCENT);
    applyTheme(savedTheme === "light" ? "light" : "dark", false);
    applyAccent(savedAccent || "#2563EB", false);
  } catch (_) {
    applyTheme("dark", false);
    applyAccent("#2563EB", false);
  }

  document.querySelectorAll(".mode-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      const next = pill.dataset.setTheme;
      applyTheme(next);
      if (window.HackAudio) window.HackAudio.playPullCord(next === "light");
      showToast(next === "light" ? "☀️ Day Campus Mode" : "🌙 Night Hackathon Mode");
    });
  });

  document.querySelectorAll(".accent-swatch").forEach((sw) => {
    sw.addEventListener("click", () => {
      applyAccent(sw.dataset.color);
      if (window.HackAudio) window.HackAudio.playBlip(640, 0.045, "triangle", 0.04);
      showToast(`✨ Accent: ${sw.dataset.name}`);
    });
  });

  customColorPicker.addEventListener("input", () => {
    applyAccent(customColorPicker.value);
  });

  function submitCustomHex() {
    const ok = applyAccent(customHexInput.value);
    if (ok) {
      showToast(`🎨 Accent set to ${currentAccent}`);
      if (window.HackAudio) window.HackAudio.playBlip(680, 0.05, "triangle", 0.04);
    } else {
      showToast("Enter a valid hex code like #8B5CF6");
    }
  }

  applyHexBtn.addEventListener("click", submitCustomHex);
  customHexInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      submitCustomHex();
    }
  });

  paletteToggleBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    setPickerOpen(!pickerOpen);
    if (window.HackAudio) window.HackAudio.playBlip(540, 0.04, "triangle", 0.035);
  });

  closePickerBtn.addEventListener("click", () => setPickerOpen(false));

  document.addEventListener("click", (e) => {
    if (
      pickerOpen &&
      !accentPicker.contains(e.target) &&
      !paletteToggleBtn.contains(e.target) &&
      !cordHitBtn.contains(e.target)
    ) {
      setPickerOpen(false);
    }
  });

  /* -------------------- Spring-Physics Hanging Pull-Cord -------------------- */
  const cord = {
    angle: 0,
    angleVel: 0,
    length: 155,
    restLength: 155,
    lenVel: 0,
    dragging: false,
    startY: 0,
    startX: 0,
    pullDist: 0,
    lastTime: performance.now(),
  };

  function triggerCordCycle() {
    if (currentTheme === "dark") {
      applyTheme("light");
      if (window.HackAudio) window.HackAudio.playPullCord(true);
      showToast("☀️ Day Campus Mode (pull again for Night + Colors)");
    } else {
      applyTheme("dark");
      setPickerOpen(true);
      if (window.HackAudio) window.HackAudio.playPullCord(false);
      showToast("🌙 Night Hackathon Mode • Pick your neon accent!");
    }
  }

  cordHitBtn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    cord.dragging = true;
    cord.startY = e.clientY;
    cord.startX = e.clientX;
    cord.pullDist = 0;
    cord.angleVel = 0;
    cord.lenVel = 0;
    cordHitBtn.classList.add("grabbing");
    cordHitBtn.setPointerCapture(e.pointerId);
  });

  cordHitBtn.addEventListener("pointermove", (e) => {
    if (!cord.dragging) return;
    const dy = Math.max(-8, Math.min(72, e.clientY - cord.startY));
    const dx = Math.max(-28, Math.min(28, e.clientX - cord.startX));
    cord.pullDist = dy;
    cord.length = cord.restLength + dy * 0.9;
    cord.angle = -dx * 0.008;
  });

  function finishCordRelease(e) {
    if (!cord.dragging) return;
    cord.dragging = false;
    cordHitBtn.classList.remove("grabbing");
    try { cordHitBtn.releasePointerCapture(e.pointerId); } catch (_) {}

    cord.lenVel = -180;
    triggerCordCycle();
    cord.pullDist = 0;
  }

  cordHitBtn.addEventListener("pointerup", finishCordRelease);
  cordHitBtn.addEventListener("pointercancel", finishCordRelease);

  function animateCord(now) {
    const dt = Math.min(0.032, (now - cord.lastTime) / 1000);
    cord.lastTime = now;

    if (!cord.dragging) {
      // Calm, steady hanging cord (zero constant swaying!) with crisp spring settle
      const angleAcc = -36 * cord.angle - 9.5 * cord.angleVel;
      cord.angleVel += angleAcc * dt;
      cord.angle += cord.angleVel * dt;
      if (Math.abs(cord.angle) < 0.001 && Math.abs(cord.angleVel) < 0.005) {
        cord.angle = 0;
        cord.angleVel = 0;
      }

      const lenAcc = -280 * (cord.length - cord.restLength) - 18 * cord.lenVel;
      cord.lenVel += lenAcc * dt;
      cord.length += cord.lenVel * dt;
      if (Math.abs(cord.length - cord.restLength) < 0.15 && Math.abs(cord.lenVel) < 0.5) {
        cord.length = cord.restLength;
        cord.lenVel = 0;
      }
    }

    const L = Math.max(100, Math.min(235, cord.length));
    const swayCtrlX = 30 - cord.angleVel * 2.2;
    const midY = L * 0.52;

    cordPivot.style.transform = `rotate(${(cord.angle * 57.2958).toFixed(2)}deg)`;
    const d = `M30 0 Q${swayCtrlX.toFixed(1)} ${midY.toFixed(1)} 30 ${L.toFixed(1)}`;
    cordPath.setAttribute("d", d);
    cordCore.setAttribute("d", d);
    cordHandle.setAttribute("transform", `translate(30, ${L.toFixed(1)})`);
    cordHitBtn.style.top = `${Math.max(46, L - 18)}px`;

    requestAnimationFrame(animateCord);
  }
  requestAnimationFrame(animateCord);

  /* -------------------- NPC Speech Dialog -------------------- */
  function showNpcDialog(npc) {
    activeNpc = npc;
    npcDialogAvatar.src = npc.photo;
    npcDialogAvatar.alt = npc.name;
    npcDialogAvatar.className = "npc-dialog-avatar " + (npc.id === "ritam" ? "photo-ritam" : "photo-ishika");
    npcDialogName.textContent = npc.name;
    npcDialogRole.textContent = npc.role;
    npcDialogText.textContent = `“${npc.greeting}”`;
    npcDialog.classList.remove("hidden");
    if (window.HackAudio) window.HackAudio.playBlip(580, 0.055, "triangle", 0.042);
  }

  function hideNpcDialog() {
    activeNpc = null;
    npcDialog.classList.add("hidden");
  }

  npcCloseBtn.addEventListener("click", hideNpcDialog);
  npcViewCardBtn.addEventListener("click", () => {
    hideNpcDialog();
    openModal("contact");
  });

  /* -------------------- Start Screen -------------------- */
  function enterHackverse() {
    if (startScreen.classList.contains("dismissed")) return;
    startScreen.classList.add("dismissed");
    engine.setPlaying(true);
    engine.spawnWarpRing(engine.player.x, engine.player.y);
    if (window.HackAudio) window.HackAudio.playOpenModal();
  }

  enterBtn.addEventListener("click", enterHackverse);
  enterClassicBtn.addEventListener("click", () => {
    enterHackverse();
    setViewMode("classic");
  });

  window.addEventListener("keydown", (e) => {
    if (!startScreen.classList.contains("dismissed") && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      enterHackverse();
    }
  });

  /* -------------------- Dual-Mode Toggle (Playable World ↔ Classic View) -------------------- */
  function setViewMode(mode) {
    viewMode = mode === "classic" ? "classic" : "world";
    const isClassic = viewMode === "classic";

    document.body.classList.toggle("mode-classic", isClassic);
    classicView.classList.toggle("hidden", !isClassic);
    modeWorldBtn.classList.toggle("active", !isClassic);
    modeClassicBtn.classList.toggle("active", isClassic);
    modeWorldBtn.setAttribute("aria-pressed", String(!isClassic));
    modeClassicBtn.setAttribute("aria-pressed", String(isClassic));

    if (isClassic) {
      closeModal();
      hideNpcDialog();
      engine.setModalOpen(true);
      populateClassicView();
      classicView.scrollTop = 0;
    } else {
      engine.setModalOpen(Boolean(activeModalId));
    }
    if (window.HackAudio) window.HackAudio.playBlip(isClassic ? 520 : 620, 0.05, "triangle", 0.036);
  }

  modeWorldBtn.addEventListener("click", () => {
    if (!startScreen.classList.contains("dismissed")) enterHackverse();
    setViewMode("world");
  });
  modeClassicBtn.addEventListener("click", () => {
    if (!startScreen.classList.contains("dismissed")) enterHackverse();
    setViewMode("classic");
  });
  classicToWorldBtn.addEventListener("click", () => setViewMode("world"));
  classicTerminalBtn.addEventListener("click", () => openModal("terminal"));

  function populateClassicView() {
    const sections = [
      { slot: ".classic-about-slot", tpl: "tpl-about", id: "about" },
      { slot: ".classic-events-slot", tpl: "tpl-events", id: "events" },
      { slot: ".classic-partners-slot", tpl: "tpl-partners", id: "partners" },
      { slot: ".classic-contact-slot", tpl: "tpl-contact", id: "contact" },
    ];
    sections.forEach(({ slot, tpl, id }) => {
      const target = classicView.querySelector(slot);
      const template = document.getElementById(tpl);
      if (!target || !template) return;
      target.innerHTML = "";
      target.appendChild(template.content.cloneNode(true));
      wireContainer(target, id, {});
    });
  }

  /* -------------------- Top Quick-Jump Nav -------------------- */
  navHomeBtn.addEventListener("click", () => {
    if (!startScreen.classList.contains("dismissed")) enterHackverse();
    if (viewMode === "classic") {
      classicView.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    closeModal();
    hideNpcDialog();
    engine.centerOnPlaza();
  });

  document.querySelectorAll("[data-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!startScreen.classList.contains("dismissed")) enterHackverse();
      const target = btn.dataset.jump;
      const subject = btn.dataset.subject || null;
      if (viewMode === "classic") {
        const el = document.getElementById(`classic-${target}`);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
        if (subject) {
          const sel = classicView.querySelector('select[name="subject"]');
          if (sel) sel.value = subject;
        }
        return;
      }
      hideNpcDialog();
      engine.jumpToBuilding(target, true, subject ? { subject } : {});
    });
  });

  function updateNavHighlight(modalId) {
    document.querySelectorAll(".nav-link").forEach((el) => {
      el.classList.toggle("active", el.dataset.jump === modalId);
    });
  }

  /* -------------------- Modal System -------------------- */
  function openModal(id, options = {}) {
    const meta = MODAL_META[id];
    const tpl = document.getElementById(`tpl-${id}`);
    if (!meta || !tpl) return;

    hideNpcDialog();
    activeModalId = id;
    modalEyebrow.textContent = meta.eyebrow;
    modalTitle.textContent = meta.title;
    modalBody.innerHTML = "";
    modalBody.appendChild(tpl.content.cloneNode(true));
    modalBody.scrollTop = 0;

    modalBackdrop.classList.add("open");
    modalBackdrop.setAttribute("aria-hidden", "false");
    engine.setModalOpen(true);
    updateNavHighlight(id);

    if (window.HackAudio) window.HackAudio.playOpenModal();

    wireContainer(modalBody, id, options);
  }

  function closeModal() {
    if (!activeModalId) return;
    activeModalId = null;
    modalBackdrop.classList.remove("open");
    modalBackdrop.setAttribute("aria-hidden", "true");
    engine.setModalOpen(viewMode === "classic");
    updateNavHighlight(null);
    if (window.HackAudio) window.HackAudio.playCloseModal();
  }

  modalCloseBtn.addEventListener("click", closeModal);
  modalBackdrop.addEventListener("click", (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

  let winnerOverrides = loadWinners();
  let activeEventTabs = {}; // preserves Overview vs Winner tab per event id
  let activeEventsGrids = []; // refresh functions for both modal & Classic View

  const winnerModalBackdrop = document.getElementById("winnerModalBackdrop");
  const winnerModalTitle = document.getElementById("winnerModalTitle");
  const winnerModalCloseBtn = document.getElementById("winnerModalCloseBtn");
  const winnerCancelBtn = document.getElementById("winnerCancelBtn");
  const winnerForm = document.getElementById("winnerForm");
  const winnerEventSelect = document.getElementById("winnerEventSelect");
  const winnerTeamInput = document.getElementById("winnerTeamInput");
  const winnerGithubInput = document.getElementById("winnerGithubInput");
  const winnerFormErr = document.getElementById("winnerFormErr");
  let winnerModalOpen = false;

  function loadWinners() {
    try {
      const raw = localStorage.getItem(STORAGE_WINNERS);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function saveWinners() {
    try { localStorage.setItem(STORAGE_WINNERS, JSON.stringify(winnerOverrides)); } catch (_) {}
  }

  function getAllEvents() {
    const base = Array.isArray(window.EVENTS_DATA) ? window.EVENTS_DATA : [];
    const customMapped = customEvents.map((ev) => ({
      id: ev.id,
      title: ev.name,
      category: ev.category === "past" ? "past" : "upcoming",
      featured: false,
      isCustom: true,
      badgeClass: ev.category === "past" ? "status-completed" : "status-upcoming",
      badgeText: ev.category === "past" ? "COMPLETED • ADDED EVENT" : "UPCOMING • ADDED EVENT",
      partnerPill: null,
      description: "Added directly inside Hackverse Town. Open the link below to view details or register.",
      actionType: "link",
      actionLabel: "OPEN EVENT",
      actionUrl: ev.url,
      winner: null,
    }));
    return [...base, ...customMapped];
  }

  function getEventWinner(ev) {
    if (ev.id in winnerOverrides) {
      return winnerOverrides[ev.id];
    }
    return ev.winner || null;
  }

  function openWinnerModal(eventId) {
    const events = getAllEvents();
    winnerEventSelect.innerHTML = "";
    events.forEach((ev) => {
      const opt = document.createElement("option");
      opt.value = ev.id;
      opt.textContent = ev.title;
      winnerEventSelect.appendChild(opt);
    });
    if (eventId) winnerEventSelect.value = eventId;

    const targetEv = events.find((e) => e.id === winnerEventSelect.value);
    const existing = targetEv ? getEventWinner(targetEv) : null;
    winnerModalTitle.textContent = existing ? "Edit Winning Team" : "Add Winning Team";
    winnerTeamInput.value = existing ? existing.teamName : "";
    winnerGithubInput.value = existing ? existing.githubUrl : "";
    winnerFormErr.textContent = "";

    winnerModalOpen = true;
    winnerModalBackdrop.classList.add("open");
    winnerModalBackdrop.setAttribute("aria-hidden", "false");
    setTimeout(() => winnerTeamInput.focus(), 60);
    if (window.HackAudio) window.HackAudio.playBlip(600, 0.04, "triangle", 0.036);
  }

  function closeWinnerModal() {
    if (!winnerModalOpen) return;
    winnerModalOpen = false;
    winnerModalBackdrop.classList.remove("open");
    winnerModalBackdrop.setAttribute("aria-hidden", "true");
    winnerFormErr.textContent = "";
  }

  winnerEventSelect.addEventListener("change", () => {
    const targetEv = getAllEvents().find((e) => e.id === winnerEventSelect.value);
    const existing = targetEv ? getEventWinner(targetEv) : null;
    winnerModalTitle.textContent = existing ? "Edit Winning Team" : "Add Winning Team";
    winnerTeamInput.value = existing ? existing.teamName : "";
    winnerGithubInput.value = existing ? existing.githubUrl : "";
    winnerFormErr.textContent = "";
  });

  winnerModalCloseBtn.addEventListener("click", closeWinnerModal);
  winnerCancelBtn.addEventListener("click", closeWinnerModal);
  winnerModalBackdrop.addEventListener("click", (e) => {
    if (e.target === winnerModalBackdrop) closeWinnerModal();
  });

  winnerForm.addEventListener("submit", (e) => {
    e.preventDefault();
    winnerFormErr.textContent = "";
    const eventId = winnerEventSelect.value;
    const teamName = winnerTeamInput.value.trim();
    const githubUrl = normalizeEventUrl(winnerGithubInput.value);

    if (teamName.length < 2) {
      winnerFormErr.textContent = "Please enter the winning team name.";
      return;
    }
    if (!githubUrl) {
      winnerFormErr.textContent = "Please enter a valid GitHub repository URL (e.g. https://github.com/team/repo).";
      return;
    }

    winnerOverrides[eventId] = { teamName, githubUrl };
    saveWinners();
    activeEventTabs[eventId] = "winner";
    refreshAllEventGrids();
    closeWinnerModal();
    showToast(`🏆 Saved winner: ${teamName}!`);
    if (window.HackAudio) window.HackAudio.playSuccess();
  });

  function refreshAllEventGrids() {
    activeEventsGrids = activeEventsGrids.filter((fn) => fn());
  }

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (winnerModalOpen) {
        closeWinnerModal();
      } else if (matrixTimer) {
        stopMatrixRain();
      } else if (pickerOpen) {
        setPickerOpen(false);
      } else if (activeModalId) {
        closeModal();
      } else if (activeNpc) {
        hideNpcDialog();
      }
    }
    if (e.key === "F3") {
      e.preventDefault();
      toggleDebug();
    }
  });

  /* -------------------- Shared Container Wiring (Modals + Classic View) -------------------- */
  function wireContainer(container, id, options) {
    // Cross-links inside modal / classic view
    container.querySelectorAll("[data-open-modal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const dest = btn.dataset.openModal;
        const subject = btn.dataset.subject || null;
        if (viewMode === "classic") {
          const el = document.getElementById(`classic-${dest}`);
          if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
          if (subject) {
            const sel = classicView.querySelector('select[name="subject"]');
            if (sel) sel.value = subject;
          }
          return;
        }
        openModal(dest, subject ? { subject } : {});
      });
    });

    if (id === "events") wireEventsSection(container);
    if (id === "contact") wireContactSection(container, options);
    if (id === "terminal") wireTerminal(container);
    if (id === "wall") wireBuildersWall(container);
    if (id === "wardrobe") wireWardrobe(container);
    if (id === "passport") wirePassport(container);
  }

  /* -------------------- Hackverse Passport Modal -------------------- */
  function wirePassport(container) {
    const grid = container.querySelector("#passportGrid");
    const summary = container.querySelector("#passportSummary");
    if (unlockedBadges.length === PASSPORT_BADGES.length) {
      summary.textContent = "👑 All 4/4 badges collected! Your glowing pixel crown is active in Hackverse Town.";
    }
    grid.innerHTML = "";
    PASSPORT_BADGES.forEach((b) => {
      const done = unlockedBadges.includes(b.id);
      const card = document.createElement("article");
      card.className = "passport-badge-card" + (done ? " unlocked" : "");
      card.innerHTML = `
        <div class="badge-emoji" aria-hidden="true">${done ? b.icon : "🔒"}</div>
        <div>
          <h3>${escapeHtml(b.name)}</h3>
          <p>${escapeHtml(done ? "Unlocked!" : b.desc)}</p>
        </div>
      `;
      grid.appendChild(card);
    });
  }

  /* -------------------- Interactive Builders' Wall (Guestbook) -------------------- */
  function wireBuildersWall(container) {
    const form = container.querySelector("#wallForm");
    const authorInput = container.querySelector("#wallAuthor");
    const stickerSelect = container.querySelector("#wallSticker");
    const noteInput = container.querySelector("#wallNote");
    const errEl = container.querySelector("#wallErr");
    const grid = container.querySelector("#wallNotesGrid");

    function renderNotes() {
      grid.innerHTML = "";
      wallNotes.forEach((entry) => {
        const card = document.createElement("article");
        card.className = "wall-sticky";
        card.innerHTML = `
          <div class="wall-sticky-top">
            <span class="wall-author">${escapeHtml(entry.author)}</span>
            <span class="wall-sticker" aria-hidden="true">${escapeHtml(entry.sticker || "✨")}</span>
          </div>
          <p>${escapeHtml(entry.note)}</p>
        `;
        grid.appendChild(card);
      });
    }

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      errEl.textContent = "";
      const note = noteInput.value.trim();
      const author = authorInput.value.trim() || "Builder";
      const sticker = stickerSelect.value || "🚀";
      if (note.length < 2) {
        errEl.textContent = "Write a short note first!";
        return;
      }
      wallNotes.unshift({ author, sticker, note });
      saveWallNotes();
      noteInput.value = "";
      renderNotes();
      showToast(`${sticker} Pinned your note to the Builders' Wall!`);
      if (window.HackAudio) window.HackAudio.playSuccess();
    });

    renderNotes();
  }

  /* -------------------- Spawn-Point Avatar Customizer Kiosk -------------------- */
  function wireWardrobe(container) {
    const previewCanvas = container.querySelector("#wardrobePreview");
    const pctx = previewCanvas.getContext("2d");
    const syncCb = container.querySelector("#syncHoodieAccent");
    const swatches = container.querySelectorAll(".hoodie-swatch");
    const accBtns = container.querySelectorAll(".accessory-btn");

    syncCb.checked = avatarState.syncAccent;

    function drawPreview() {
      pctx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
      const hoodie = avatarState.syncAccent ? currentAccent : avatarState.hoodieColor;
      const s = 4;
      const ox = 60;
      const oy = 96;

      // Ground shadow
      pctx.fillStyle = "rgba(0,0,0,0.35)";
      pctx.beginPath();
      pctx.ellipse(ox, oy + 6, 26, 8, 0, 0, Math.PI * 2);
      pctx.fill();

      // Legs
      pctx.fillStyle = "#0F172A";
      pctx.fillRect(ox - 4 * s, oy - 1 * s, 3 * s, 6 * s);
      pctx.fillRect(ox + 1 * s, oy - 1 * s, 3 * s, 6 * s);
      pctx.fillStyle = "#F8FAFC";
      pctx.fillRect(ox - 4 * s, oy + 4 * s, 3 * s, 2 * s);
      pctx.fillRect(ox + 1 * s, oy + 4 * s, 3 * s, 2 * s);

      // Backpack behind/side glimpse
      if (avatarState.accessory === "backpack") {
        pctx.fillStyle = "#1E293B";
        pctx.fillRect(ox - 8 * s, oy - 10 * s, 3 * s, 8 * s);
        pctx.fillRect(ox + 5 * s, oy - 10 * s, 3 * s, 8 * s);
      }

      // Hoodie body
      pctx.fillStyle = hoodie;
      pctx.fillRect(ox - 6 * s, oy - 11 * s, 12 * s, 11 * s);
      pctx.fillStyle = "rgba(255,255,255,0.28)";
      pctx.fillRect(ox - 1 * s, oy - 11 * s, 2 * s, 11 * s);
      pctx.fillStyle = hoodie;
      pctx.fillRect(ox - 8 * s, oy - 10 * s, 2 * s, 7 * s);
      pctx.fillRect(ox + 6 * s, oy - 10 * s, 2 * s, 7 * s);

      // Head
      pctx.fillStyle = "#F4C9A8";
      pctx.fillRect(ox - 5 * s, oy - 20 * s, 10 * s, 9 * s);

      if (avatarState.accessory === "hoodie-up") {
        pctx.fillStyle = hoodie;
        pctx.fillRect(ox - 6 * s, oy - 23 * s, 12 * s, 10 * s);
        pctx.fillStyle = "#F4C9A8";
        pctx.fillRect(ox - 4 * s, oy - 19 * s, 8 * s, 6 * s);
      } else {
        pctx.fillStyle = "#1E1B2E";
        pctx.fillRect(ox - 6 * s, oy - 22 * s, 12 * s, 4 * s);
        pctx.fillStyle = currentAccent;
        pctx.fillRect(ox - 6 * s, oy - 17 * s, 2 * s, 4 * s);
        pctx.fillRect(ox + 4 * s, oy - 17 * s, 2 * s, 4 * s);
        pctx.fillRect(ox - 5 * s, oy - 23 * s, 10 * s, 1.5 * s);
      }

      if (avatarState.accessory === "sunglasses") {
        pctx.fillStyle = "#090D16";
        pctx.fillRect(ox - 4 * s, oy - 16 * s, 8 * s, 3 * s);
        pctx.fillStyle = "#60A5FA";
        pctx.fillRect(ox - 3 * s, oy - 16 * s, 2 * s, 1 * s);
        pctx.fillRect(ox + 1 * s, oy - 16 * s, 2 * s, 1 * s);
      } else {
        pctx.fillStyle = "#0F172A";
        pctx.fillRect(ox - 3 * s, oy - 15 * s, 2 * s, 2 * s);
        pctx.fillRect(ox + 1 * s, oy - 15 * s, 2 * s, 2 * s);
      }
    }

    function syncUI() {
      swatches.forEach((sw) => {
        sw.classList.toggle("active", !avatarState.syncAccent && sw.dataset.hoodie.toUpperCase() === avatarState.hoodieColor.toUpperCase());
      });
      accBtns.forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.acc === avatarState.accessory);
      });
      engine.setAvatar(avatarState);
      saveAvatarState();
      drawPreview();
    }

    syncCb.addEventListener("change", () => {
      avatarState.syncAccent = syncCb.checked;
      syncUI();
      if (window.HackAudio) window.HackAudio.playBlip(560, 0.04, "triangle", 0.032);
    });

    swatches.forEach((sw) => {
      sw.addEventListener("click", () => {
        avatarState.syncAccent = false;
        syncCb.checked = false;
        avatarState.hoodieColor = sw.dataset.hoodie;
        syncUI();
        if (window.HackAudio) window.HackAudio.playBlip(620, 0.04, "triangle", 0.032);
      });
    });

    accBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        avatarState.accessory = btn.dataset.acc;
        syncUI();
        if (window.HackAudio) window.HackAudio.playBlip(660, 0.04, "triangle", 0.032);
      });
    });

    syncUI();
  }

  /* -------------------- Events Section + Per-Event Winner Sub-Tab + `+` Add Event -------------------- */
  function wireEventsSection(container) {
    const grid = container.querySelector('[data-role="events-grid"]');
    const tabs = container.querySelectorAll(".filter-tab");
    const addBtn = container.querySelector('[data-action="toggle-add-event"]');
    const addForm = container.querySelector('[data-role="add-event-form"]');
    const cancelBtn = container.querySelector('[data-action="cancel-add-event"]');
    const errEl = container.querySelector('[data-role="add-event-error"]');

    let currentFilter = "all";

    function applyFilter() {
      grid.querySelectorAll(".event-card").forEach((card) => {
        const show = currentFilter === "all" || card.dataset.category === currentFilter;
        card.classList.toggle("hidden", !show);
      });
    }

    function renderEventCards() {
      if (!document.body.contains(grid)) return false;
      grid.innerHTML = "";
      const allEvents = getAllEvents();

      allEvents.forEach((ev) => {
        const winner = getEventWinner(ev);
        const tabState = activeEventTabs[ev.id] || "overview";

        const card = document.createElement("article");
        card.className = "glass-card event-card" + (ev.featured ? " event-featured" : ev.isCustom ? "" : " event-teaser");
        card.dataset.category = ev.category === "past" ? "past" : "upcoming";
        card.dataset.eventId = ev.id;

        const partnerHtml = ev.partnerPill
          ? `<span class="partner-pill">${escapeHtml(ev.partnerPill)}</span>`
          : "";
        const removeHtml = ev.isCustom
          ? `<button type="button" class="event-remove-btn" data-remove-id="${escapeHtml(ev.id)}" title="Remove event" aria-label="Remove ${escapeHtml(ev.title)}">×</button>`
          : "";

        let actionHtml = "";
        if (ev.actionType === "link") {
          actionHtml = `
            <a href="${escapeHtml(ev.actionUrl)}" target="_blank" rel="noopener noreferrer" class="btn-primary btn-sm">
              <span>${escapeHtml(ev.actionLabel)}</span>
              <span aria-hidden="true">↗</span>
            </a>
          `;
        } else if (ev.actionType === "modal") {
          const subjAttr = ev.actionSubject ? ` data-subject="${escapeHtml(ev.actionSubject)}"` : "";
          actionHtml = `
            <button type="button" class="btn-ghost btn-sm" data-open-modal="${escapeHtml(ev.actionModal)}"${subjAttr}>
              ${escapeHtml(ev.actionLabel)}
            </button>
          `;
        }

        const winnerBodyHtml = winner
          ? `
            <div class="winner-card-glass">
              <div class="winner-team-row">
                <div class="winner-trophy-badge" aria-hidden="true">🏆</div>
                <h4 class="winner-team-name">${escapeHtml(winner.teamName)}</h4>
              </div>
              <div class="winner-card-actions">
                <a href="${escapeHtml(winner.githubUrl)}" target="_blank" rel="noopener noreferrer" class="btn-primary btn-sm">
                  <span>VIEW ON GITHUB</span>
                  <span aria-hidden="true">↗</span>
                </a>
                <button type="button" class="btn-ghost btn-sm" data-edit-winner="${escapeHtml(ev.id)}">
                  Edit
                </button>
              </div>
            </div>
          `
          : `
            <div class="winner-empty">
              <p class="winner-empty-text">Winning team hasn't been announced yet.</p>
              <button type="button" class="btn-primary btn-sm" data-add-winner="${escapeHtml(ev.id)}">
                <span>+ Add Winner</span>
              </button>
            </div>
          `;

        card.innerHTML = `
          <div class="event-card-head">
            <span class="status-badge ${escapeHtml(ev.badgeClass)}">${escapeHtml(ev.badgeText)}</span>
            ${partnerHtml}
            ${removeHtml}
          </div>
          <h3>${escapeHtml(ev.title)}</h3>
          <div class="event-subtabs" role="tablist" aria-label="Event details tabs">
            <button type="button" class="event-subtab${tabState === "overview" ? " active" : ""}" role="tab" aria-selected="${tabState === "overview"}" data-subtab="overview">Overview</button>
            <button type="button" class="event-subtab${tabState === "winner" ? " active" : ""}" role="tab" aria-selected="${tabState === "winner"}" data-subtab="winner">Winner 🏆</button>
          </div>
          <div class="event-tabpanel${tabState === "overview" ? "" : " hidden"}" data-panel="overview">
            <p>${escapeHtml(ev.description)}</p>
            <div class="event-card-foot">${actionHtml}</div>
          </div>
          <div class="event-tabpanel${tabState === "winner" ? "" : " hidden"}" data-panel="winner">
            ${winnerBodyHtml}
          </div>
        `;

        // Wire segmented Overview | Winner sub-tabs
        const subBtns = card.querySelectorAll(".event-subtab");
        const ovPanel = card.querySelector('[data-panel="overview"]');
        const winPanel = card.querySelector('[data-panel="winner"]');
        subBtns.forEach((sb) => {
          sb.addEventListener("click", () => {
            const next = sb.dataset.subtab;
            activeEventTabs[ev.id] = next;
            subBtns.forEach((b) => {
              const active = b === sb;
              b.classList.toggle("active", active);
              b.setAttribute("aria-selected", String(active));
            });
            ovPanel.classList.toggle("hidden", next !== "overview");
            winPanel.classList.toggle("hidden", next !== "winner");
            if (window.HackAudio) window.HackAudio.playBlip(540, 0.036, "triangle", 0.03);
          });
        });

        // Wire cross-modal links inside Overview tab
        card.querySelectorAll("[data-open-modal]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const dest = btn.dataset.openModal;
            const subject = btn.dataset.subject || null;
            if (viewMode === "classic") {
              const el = document.getElementById(`classic-${dest}`);
              if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
              if (subject) {
                const sel = classicView.querySelector('select[name="subject"]');
                if (sel) sel.value = subject;
              }
              return;
            }
            openModal(dest, subject ? { subject } : {});
          });
        });

        // Wire + Add Winner / Edit buttons
        const addWinBtn = card.querySelector("[data-add-winner]");
        if (addWinBtn) {
          addWinBtn.addEventListener("click", () => openWinnerModal(ev.id));
        }
        const editWinBtn = card.querySelector("[data-edit-winner]");
        if (editWinBtn) {
          editWinBtn.addEventListener("click", () => openWinnerModal(ev.id));
        }

        // Wire Remove button for custom added events
        const remBtn = card.querySelector("[data-remove-id]");
        if (remBtn) {
          remBtn.addEventListener("click", () => {
            customEvents = customEvents.filter((item) => item.id !== ev.id);
            delete winnerOverrides[ev.id];
            saveCustomEvents();
            saveWinners();
            refreshAllEventGrids();
            showToast(`Removed "${ev.title}"`);
          });
        }

        grid.appendChild(card);
      });

      applyFilter();
      return true;
    }

    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        currentFilter = tab.dataset.filter;
        tabs.forEach((t) => {
          const active = t === tab;
          t.classList.toggle("active", active);
          t.setAttribute("aria-selected", String(active));
        });
        applyFilter();
        if (window.HackAudio) window.HackAudio.playBlip(520, 0.04, "triangle", 0.032);
      });
    });

    if (addBtn && addForm) {
      addBtn.addEventListener("click", () => {
        addForm.classList.toggle("hidden");
        errEl.textContent = "";
        if (!addForm.classList.contains("hidden")) {
          const nameInput = addForm.querySelector('input[name="eventName"]');
          if (nameInput) nameInput.focus();
        }
        if (window.HackAudio) window.HackAudio.playBlip(600, 0.04, "triangle", 0.035);
      });
    }

    if (cancelBtn && addForm) {
      cancelBtn.addEventListener("click", () => {
        addForm.classList.add("hidden");
        errEl.textContent = "";
      });
    }

    if (addForm) {
      addForm.addEventListener("submit", (e) => {
        e.preventDefault();
        errEl.textContent = "";
        const name = addForm.eventName.value.trim();
        const url = normalizeEventUrl(addForm.eventLink.value);
        const category = addForm.eventCategory.value === "past" ? "past" : "upcoming";

        if (name.length < 2) {
          errEl.textContent = "Please enter an event name.";
          return;
        }
        if (!url) {
          errEl.textContent = "Please enter a valid event link (e.g. https://unstop.com/...).";
          return;
        }

        customEvents.push({
          id: "ev_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
          name,
          url,
          category,
        });
        saveCustomEvents();
        addForm.reset();
        addForm.classList.add("hidden");
        refreshAllEventGrids();
        showToast(`✅ Added "${name}" to Events!`);
        if (window.HackAudio) window.HackAudio.playSuccess();
      });
    }

    activeEventsGrids.push(renderEventCards);
    renderEventCards();
  }

  /* -------------------- Contact Section -------------------- */
  function wireContactSection(container, options) {
    const copyBtn = container.querySelector('[data-action="copy-email"]');
    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        const text = copyBtn.dataset.copy;
        try {
          await navigator.clipboard.writeText(text);
        } catch (_) {
          const ta = document.createElement("textarea");
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
        showToast(`📋 Copied ${text}`);
        if (window.HackAudio) window.HackAudio.playBlip(720, 0.05, "triangle", 0.04);
      });
    }

    const subjectSelect = container.querySelector('select[name="subject"]');
    if (subjectSelect && options.subject) {
      subjectSelect.value = options.subject;
    }

    const form = container.querySelector('[data-role="contact-form"]');
    if (!form) return;

    const errName = form.querySelector('[data-err="name"]');
    const errEmail = form.querySelector('[data-err="email"]');
    const errMessage = form.querySelector('[data-err="message"]');
    const submitBtn = form.querySelector('[data-role="cf-submit"]');
    const successBox = form.querySelector('[data-role="cf-success"]');
    const resetBtn = form.querySelector('[data-role="cf-reset"]');

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      errName.textContent = "";
      errEmail.textContent = "";
      errMessage.textContent = "";

      let valid = true;
      const nameVal = form.name.value.trim();
      const emailVal = form.email.value.trim();
      const msgVal = form.message.value.trim();

      if (nameVal.length < 2) {
        errName.textContent = "Please enter your name.";
        valid = false;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
        errEmail.textContent = "Please enter a valid email address.";
        valid = false;
      }
      if (msgVal.length < 10) {
        errMessage.textContent = "Please write at least 10 characters.";
        valid = false;
      }

      if (!valid) {
        if (window.HackAudio) window.HackAudio.playBlip(220, 0.08, "sawtooth", 0.028);
        return;
      }

      submitBtn.disabled = true;
      submitBtn.querySelector("span").textContent = "SENDING...";

      setTimeout(() => {
        submitBtn.classList.add("hidden");
        successBox.classList.remove("hidden");
        showToast("🚀 Message received by Hack Community!");
        if (window.HackAudio) window.HackAudio.playSuccess();
      }, 420);
    });

    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        form.reset();
        submitBtn.disabled = false;
        submitBtn.querySelector("span").textContent = "SEND MESSAGE";
        submitBtn.classList.remove("hidden");
        successBox.classList.add("hidden");
      });
    }
  }

  /* -------------------- Easter Egg: CLI Terminal + Matrix Rain -------------------- */
  function wireTerminal(container) {
    const out = container.querySelector("#termOutput");
    const form = container.querySelector("#termForm");
    const input = container.querySelector("#termInput");

    function print(text, cls = "") {
      const line = document.createElement("div");
      if (cls) line.className = cls;
      line.textContent = text;
      out.appendChild(line);
      out.scrollTop = out.scrollHeight;
    }

    print("Welcome to Hackverse CLI v2.0 — Hack Community Terminal", "term-line-ok");
    print("Type 'help' to see available commands.", "term-line-muted");
    print("");

    function runCmd(raw) {
      const cmd = raw.trim().toLowerCase();
      if (!cmd) return;
      print(`builder@hackverse:~$ ${raw}`, "term-line-cmd");

      switch (cmd) {
        case "help":
          print("Available commands:");
          print("  help      - show this command list", "term-line-muted");
          print("  about     - open About HQ modal", "term-line-muted");
          print("  events    - open OpenVerse Arena modal", "term-line-muted");
          print("  partners  - open Partners Hall modal", "term-line-muted");
          print("  contact   - open Contact Desk modal", "term-line-muted");
          print("  matrix    - toggle Matrix rain overlay", "term-line-muted");
          print("  clear     - clear terminal & stop matrix", "term-line-muted");
          print("  team      - list core organizers", "term-line-muted");
          print("  chai      - brew virtual chai (+10 Caffeine)", "term-line-muted");
          break;
        case "about":
        case "events":
        case "partners":
        case "contact":
          print(`Opening ${cmd.toUpperCase()}...`, "term-line-ok");
          setTimeout(() => openModal(cmd), 160);
          break;
        case "matrix":
          print("Entering the Matrix... press ESC or type 'clear' to exit.", "term-line-ok");
          startMatrixRain();
          closeModal();
          break;
        case "clear":
          out.innerHTML = "";
          stopMatrixRain();
          print("Terminal cleared.", "term-line-muted");
          break;
        case "team":
          print("Core Team / Organizers:", "term-line-ok");
          print("  • Ishika Pandey  (rahi7102005@gmail.com | 6296528421)");
          print("  • Ritam Pal      (ritamesh2006@gmail.com | 6290 721 531)");
          break;
        case "chai":
          print("☕ Fresh masala chai served! +10 Caffeine.", "term-line-warn");
          if (window.HackAudio) window.HackAudio.playSuccess();
          showToast("☕ +10 Caffeine from CLI!");
          break;
        case "whoami":
          print("curious-builder @ Hack Community (India)", "term-line-ok");
          break;
        case "ls":
          print("about/  openverse-arena/  partners/  contact/  chai-stall/  notice-gate/");
          break;
        default:
          print(`Command not found: '${cmd}'. Try 'help'.`, "term-line-err");
      }
      if (window.HackAudio) window.HackAudio.playBlip(560, 0.035, "square", 0.024);
    }

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = input.value;
      input.value = "";
      runCmd(val);
    });

    container.querySelectorAll(".cmd-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        runCmd(chip.dataset.cmd);
        input.focus();
      });
    });

    setTimeout(() => input.focus(), 80);
  }

  function startMatrixRain() {
    if (matrixTimer) return;
    matrixCanvas.classList.remove("hidden");
    matrixExitBtn.classList.remove("hidden");

    const ctx = matrixCanvas.getContext("2d");
    matrixCanvas.width = window.innerWidth;
    matrixCanvas.height = window.innerHeight;

    const fontSize = 16;
    const cols = Math.floor(matrixCanvas.width / fontSize);
    const drops = Array.from({ length: cols }, () => Math.random() * -40);
    const chars = "01HACKCOMMUNITY</>{}アイウエオカキクケコ";

    matrixTimer = setInterval(() => {
      ctx.fillStyle = "rgba(4, 10, 8, 0.09)";
      ctx.fillRect(0, 0, matrixCanvas.width, matrixCanvas.height);

      ctx.fillStyle = "#22C55E";
      ctx.font = `bold ${fontSize}px "JetBrains Mono", monospace`;

      for (let i = 0; i < drops.length; i++) {
        const ch = chars[Math.floor(Math.random() * chars.length)];
        ctx.fillText(ch, i * fontSize, drops[i] * fontSize);
        if (drops[i] * fontSize > matrixCanvas.height && Math.random() > 0.975) {
          drops[i] = 0;
        }
        drops[i] += 1;
      }
    }, 45);
    showToast("🟩 Matrix mode enabled — press ESC to exit");
  }

  function stopMatrixRain() {
    if (!matrixTimer) return;
    clearInterval(matrixTimer);
    matrixTimer = null;
    matrixCanvas.classList.add("hidden");
    matrixExitBtn.classList.add("hidden");
  }

  matrixExitBtn.addEventListener("click", stopMatrixRain);

  /* -------------------- Audio Toggle -------------------- */
  audioToggle.addEventListener("click", () => {
    const enabled = window.HackAudio ? window.HackAudio.toggle() : false;
    audioToggle.setAttribute("aria-pressed", String(enabled));
    audioIconOff.classList.toggle("hidden", enabled);
    audioIconOn.classList.toggle("hidden", !enabled);
    showToast(enabled ? "🔊 Retro SFX Enabled" : "🔇 Retro SFX Muted");
  });

  /* -------------------- [F3] Dev Inspector -------------------- */
  function toggleDebug() {
    debugVisible = !debugVisible;
    debugOverlay.classList.toggle("hidden", !debugVisible);
    debugToggleBtn.setAttribute("aria-pressed", String(debugVisible));
  }

  debugToggleBtn.addEventListener("click", toggleDebug);

  /* -------------------- Mobile Virtual D-pad -------------------- */
  document.querySelectorAll(".dpad-btn").forEach((btn) => {
    const dir = btn.dataset.dir;
    const press = (e) => {
      e.preventDefault();
      btn.classList.add("pressed");
      engine.setTouchDir(dir, true);
    };
    const release = (e) => {
      e.preventDefault();
      btn.classList.remove("pressed");
      engine.setTouchDir(dir, false);
    };
    btn.addEventListener("pointerdown", press);
    btn.addEventListener("pointerup", release);
    btn.addEventListener("pointercancel", release);
    btn.addEventListener("pointerleave", release);
  });

  /* -------------------- Apply Initial Avatar -------------------- */
  engine.setAvatar(avatarState);

  /* -------------------- Cyber-Radar Click-to-Teleport & Collapse -------------------- */
  if (minimapCanvas) {
    minimapCanvas.addEventListener("click", (e) => {
      if (!startScreen.classList.contains("dismissed")) enterHackverse();
      if (viewMode === "classic") setViewMode("world");
      const jumped = engine.handleRadarClick(e.clientX, e.clientY);
      if (jumped) {
        showToast(`⚡ Warped to ${jumped.label}`);
      }
    });
  }

  if (radarToggleBtn && minimapWrap) {
    // Auto-collapse radar on narrow mobile screens for extra breathing room
    if (window.innerWidth <= 640) {
      minimapWrap.classList.add("collapsed");
      radarToggleBtn.setAttribute("aria-expanded", "false");
      radarToggleBtn.textContent = "▸";
    }
    radarToggleBtn.addEventListener("click", () => {
      const collapsed = minimapWrap.classList.toggle("collapsed");
      radarToggleBtn.setAttribute("aria-expanded", String(!collapsed));
      radarToggleBtn.textContent = collapsed ? "▸" : "▾";
    });
  }

  /* -------------------- Weather Toggle (Clear | Rain) -------------------- */
  if (weatherToggleBtn) {
    weatherToggleBtn.addEventListener("click", () => {
      weatherMode = weatherMode === "clear" ? "rain" : "clear";
      engine.setWeather(weatherMode);
      const isRain = weatherMode === "rain";
      weatherToggleBtn.setAttribute("aria-pressed", String(isRain));
      weatherIcon.textContent = isRain ? "🌧" : "☀";
      weatherLabel.textContent = isRain ? "RAIN" : "CLEAR";
      showToast(isRain ? "🌧 Neon Rain Mode" : "☀️ Clear Skies");
      if (window.HackAudio) window.HackAudio.playBlip(isRain ? 420 : 620, 0.05, "triangle", 0.032);
    });
  }

  /* -------------------- Bug Hunt Counter Replay -------------------- */
  if (bugCounterChip) {
    bugCounterChip.addEventListener("click", () => {
      const fixed = engine.bugs.filter((b) => b.squashed).length;
      if (fixed === engine.bugs.length) {
        engine.resetBugs();
        showToast("🐛 New bugs spawned! Happy hunting!");
      } else {
        showToast("Hint: Check behind trees, near the Chai Stall, and by Events!");
      }
    });
  }

  /* -------------------- Apply Initial Passport & Crown -------------------- */
  updatePassportUI();

  if (passportBtn) {
    passportBtn.addEventListener("click", () => {
      if (!startScreen.classList.contains("dismissed")) enterHackverse();
      openModal("passport");
    });
  }

  /* -------------------- Postcard / Screenshot Mode -------------------- */
  function openPostcard() {
    if (!startScreen.classList.contains("dismissed")) enterHackverse();
    closeModal();
    hideNpcDialog();
    document.body.classList.add("postcard-mode");
    postcardOverlay.classList.remove("hidden");
  }

  function closePostcard() {
    document.body.classList.remove("postcard-mode");
    postcardOverlay.classList.add("hidden");
  }

  if (postcardBtn) postcardBtn.addEventListener("click", openPostcard);
  if (postcardCloseBtn) postcardCloseBtn.addEventListener("click", closePostcard);

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && document.body.classList.contains("postcard-mode")) {
      closePostcard();
    }
  });

  if (postcardDownloadBtn) {
    postcardDownloadBtn.addEventListener("click", () => {
      const w = 1080;
      const h = 720;
      const border = 26;
      const footerH = 74;
      const out = document.createElement("canvas");
      out.width = w;
      out.height = h;
      const octx = out.getContext("2d");

      // Cream retro postcard background
      octx.fillStyle = "#FAF5E9";
      octx.fillRect(0, 0, w, h);

      // Draw live canvas cropped nicely inside the postcard window
      const cw = gameCanvas.width;
      const ch = gameCanvas.height;
      const targetW = w - border * 2;
      const targetH = h - border - footerH;
      const scale = Math.max(targetW / cw, targetH / ch);
      const sw = targetW / scale;
      const sh = targetH / scale;
      const sx = (cw - sw) / 2;
      const sy = (ch - sh) / 2;

      octx.imageSmoothingEnabled = false;
      octx.drawImage(gameCanvas, sx, sy, sw, sh, border, border, targetW, targetH);

      // Frame accent rim
      octx.strokeStyle = currentAccent;
      octx.lineWidth = 4;
      octx.strokeRect(border, border, targetW, targetH);

      // Postcard greeting text
      octx.fillStyle = "#0F172A";
      octx.font = 'bold 20px "JetBrains Mono", monospace';
      octx.textAlign = "left";
      octx.textBaseline = "middle";
      octx.fillText("Greetings from Hackverse Town! • Hack Community", border + 4, h - footerH / 2 - 8);
      octx.fillStyle = "#475569";
      octx.font = '600 13px "JetBrains Mono", monospace';
      octx.fillText("Code. Collaborate. Conquer.", border + 4, h - footerH / 2 + 16);

      const link = document.createElement("a");
      link.download = "hackverse-postcard.png";
      link.href = out.toDataURL("image/png");
      link.click();
      showToast("📸 Postcard saved as hackverse-postcard.png!");
      if (window.HackAudio) window.HackAudio.playSuccess();
    });
  }

  /* -------------------- Secret Konami Code (↑ ↑ ↓ ↓ ← → ← → B A) -------------------- */
  const KONAMI = ["arrowup", "arrowup", "arrowdown", "arrowdown", "arrowleft", "arrowright", "arrowleft", "arrowright", "b", "a"];
  let konamiIdx = 0;
  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (k === KONAMI[konamiIdx]) {
      konamiIdx += 1;
      if (konamiIdx === KONAMI.length) {
        konamiIdx = 0;
        engine.triggerPartyMode(12);
        showToast("🎉 KONAMI PARTY MODE! Rainbow lamps & Speed Boost!");
        if (window.HackAudio) window.HackAudio.playSuccess();
      }
    } else {
      konamiIdx = k === KONAMI[0] ? 1 : 0;
    }
  });

  touchActionBtn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (!startScreen.classList.contains("dismissed")) {
      enterHackverse();
      return;
    }
    engine.interactNearest();
  });
})();
