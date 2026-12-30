/* ==========================================================================
   HACKVERSE TOWN — Subtle Retro Web Audio Synthesizer
   Muted by default so visitors aren't startled.
   ========================================================================== */

(function () {
  "use strict";

  class RetroAudio {
    constructor() {
      this.muted = true;
      this.ctx = null;
      this.stepAlt = false;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggle() {
      this.muted = !this.muted;
      if (!this.muted) {
        this.ensureContext();
        this.playBlip(580, 0.055, "triangle", 0.06);
      }
      return !this.muted;
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
    }

    playBlip(freq = 520, duration = 0.05, type = "square", volume = 0.035) {
      if (this.muted) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, now + duration);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    }

    playStep() {
      if (this.muted) return;
      this.stepAlt = !this.stepAlt;
      const freq = this.stepAlt ? 155 : 138;
      this.playBlip(freq, 0.032, "triangle", 0.022);
    }

    playOpenModal() {
      if (this.muted) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const notes = [392, 523.25, 659.25];
      notes.forEach((n, i) => {
        setTimeout(() => this.playBlip(n, 0.08, "triangle", 0.045), i * 48);
      });
    }

    playCloseModal() {
      if (this.muted) return;
      this.playBlip(340, 0.06, "triangle", 0.035);
      setTimeout(() => this.playBlip(250, 0.07, "triangle", 0.028), 38);
    }

    playPullCord(toLight) {
      if (this.muted) return;
      this.playBlip(toLight ? 660 : 420, 0.045, "square", 0.035);
      setTimeout(() => this.playBlip(toLight ? 880 : 310, 0.06, "triangle", 0.032), 42);
    }

    playWarp() {
      if (this.muted) return;
      const notes = [330, 494, 659, 880];
      notes.forEach((n, i) => {
        setTimeout(() => this.playBlip(n, 0.065, "sine", 0.032), i * 32);
      });
    }

    playSuccess() {
      if (this.muted) return;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => {
        setTimeout(() => this.playBlip(n, 0.11, "triangle", 0.048), i * 62);
      });
    }

    /* Chill Looping 8-bit / Lo-Fi Synth Beat for the Chai Stall Boombox */
    toggleBoombox() {
      if (this.boomboxOn) {
        this.stopBoombox();
        return false;
      }
      this.startBoombox();
      return true;
    }

    startBoombox() {
      const ctx = this.ensureContext();
      if (!ctx || this.boomboxOn) return;
      this.boomboxOn = true;
      this.bbStep = 0;

      // Warm chill chord progression (Fmaj7 -> Em7 -> Dm7 -> Cmaj7)
      const chords = [
        [174.61, 220.0, 261.63, 329.63],
        [164.81, 196.0, 246.94, 293.66],
        [146.83, 174.61, 220.0, 261.63],
        [130.81, 164.81, 196.0, 246.94],
      ];
      const melody = [523.25, 0, 659.25, 587.33, 523.25, 0, 392.0, 440.0];

      this.bbTimer = setInterval(() => {
        if (!this.boomboxOn || !this.ctx) return;
        const now = this.ctx.currentTime;
        const step = this.bbStep % 16;
        const bar = Math.floor(step / 4);

        // Soft warm chord pad on every bar start
        if (step % 4 === 0) {
          chords[bar].forEach((freq) => {
            const o = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            const flt = this.ctx.createBiquadFilter();
            o.type = "triangle";
            o.frequency.setValueAtTime(freq, now);
            flt.type = "lowpass";
            flt.frequency.setValueAtTime(920, now);
            g.gain.setValueAtTime(0.0001, now);
            g.gain.linearRampToValueAtTime(0.022, now + 0.08);
            g.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);
            o.connect(flt);
            flt.connect(g);
            g.connect(this.ctx.destination);
            o.start(now);
            o.stop(now + 1.5);
          });
        }

        // Gentle lo-fi kick on beats 0 & 2
        if (step % 4 === 0 || step % 4 === 2) {
          const ko = this.ctx.createOscillator();
          const kg = this.ctx.createGain();
          ko.type = "sine";
          ko.frequency.setValueAtTime(115, now);
          ko.frequency.exponentialRampToValueAtTime(38, now + 0.14);
          kg.gain.setValueAtTime(0.08, now);
          kg.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
          ko.connect(kg);
          kg.connect(this.ctx.destination);
          ko.start(now);
          ko.stop(now + 0.2);
        }

        // Soft closed hi-hat tick
        if (step % 2 === 1) {
          const ho = this.ctx.createOscillator();
          const hg = this.ctx.createGain();
          ho.type = "square";
          ho.frequency.setValueAtTime(2400 + Math.random() * 500, now);
          hg.gain.setValueAtTime(0.005, now);
          hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
          ho.connect(hg);
          hg.connect(this.ctx.destination);
          ho.start(now);
          ho.stop(now + 0.04);
        }

        // Cute gentle 8-bit melody note
        const mNote = melody[step % melody.length];
        if (mNote > 0 && step % 2 === 0) {
          const mo = this.ctx.createOscillator();
          const mg = this.ctx.createGain();
          mo.type = "sine";
          mo.frequency.setValueAtTime(mNote, now);
          mg.gain.setValueAtTime(0.0001, now);
          mg.gain.linearRampToValueAtTime(0.024, now + 0.02);
          mg.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
          mo.connect(mg);
          mg.connect(this.ctx.destination);
          mo.start(now);
          mo.stop(now + 0.36);
        }

        this.bbStep += 1;
      }, 360);
    }

    stopBoombox() {
      this.boomboxOn = false;
      if (this.bbTimer) {
        clearInterval(this.bbTimer);
        this.bbTimer = null;
      }
    }
  }

  window.HackAudio = new RetroAudio();
})();
