import { MUSIC_URLS } from "../assets.js";
import { DEFAULT_PLAYER_CHARACTER, PLAYER_CHARACTERS } from "../config/tuning.js";

const SETTINGS_KEY = "ocean-cat-settings-v1";

export function readSettings() {
  try {
    const value = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}");
    return {
      controls: value.controls === "wasd" ? "wasd" : "arrows",
      difficulty: value.difficulty ?? "easy",
      character: PLAYER_CHARACTERS[value.character] ? value.character : DEFAULT_PLAYER_CHARACTER,
      musicVolume: Number.isFinite(value.musicVolume) ? value.musicVolume : 0.5,
      sfxVolume: Number.isFinite(value.sfxVolume) ? value.sfxVolume : 0.7,
    };
  } catch {
    return {
      controls: "arrows",
      difficulty: "easy",
      character: DEFAULT_PLAYER_CHARACTER,
      musicVolume: 0.5,
      sfxVolume: 0.7,
    };
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Settings still work for the current tab when storage is unavailable.
  }
}

export default class AudioManager {
  constructor() {
    this.settings = readSettings();
    this.tracks = {
      menu: new Audio(MUSIC_URLS.menu),
      gameplay: new Audio(MUSIC_URLS.gameplay),
      gameOver: new Audio(MUSIC_URLS.gameOver),
    };
    this.current = null;
    this.fadeFrame = 0;
    this.unlocked = false;
    for (const [key, track] of Object.entries(this.tracks)) {
      track.preload = "auto";
      track.loop = key !== "gameOver";
      track.volume = this.settings.musicVolume;
    }
    this.unlock = () => {
      this.unlocked = true;
      window.removeEventListener("pointerdown", this.unlock);
      window.removeEventListener("keydown", this.unlock);
      if (this.current) this.current.play().catch(() => {});
    };
    window.addEventListener("pointerdown", this.unlock, { once: true });
    window.addEventListener("keydown", this.unlock, { once: true });
  }

  play(name, { restart = false, fadeMs = 500 } = {}) {
    const next = this.tracks[name];
    if (!next) return;
    if (this.current === next && !restart) return;
    const previous = this.current;
    this.current = next;
    next.loop = name !== "gameOver";
    next.currentTime = 0;
    next.volume = previous ? 0 : this.settings.musicVolume;
    if (this.unlocked) next.play().catch(() => {});
    if (previous) this.fade(previous, next, fadeMs);
  }

  fade(previous, next, duration) {
    cancelAnimationFrame(this.fadeFrame);
    const started = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - started) / duration);
      previous.volume = this.settings.musicVolume * (1 - t);
      next.volume = this.settings.musicVolume * t;
      if (t >= 1) {
        previous.pause();
        previous.currentTime = 0;
        this.fadeFrame = 0;
      } else {
        this.fadeFrame = requestAnimationFrame(tick);
      }
    };
    this.fadeFrame = requestAnimationFrame(tick);
  }

  setMusicVolume(value) {
    this.settings.musicVolume = Math.max(0, Math.min(1, value));
    saveSettings(this.settings);
    if (this.current) this.current.volume = this.settings.musicVolume;
  }

  setSfxVolume(value) {
    this.settings.sfxVolume = Math.max(0, Math.min(1, value));
    saveSettings(this.settings);
  }

  updateSettings(changes) {
    this.settings = { ...this.settings, ...changes };
    saveSettings(this.settings);
  }

  stopAll() {
    cancelAnimationFrame(this.fadeFrame);
    for (const track of Object.values(this.tracks)) {
      track.pause();
      track.currentTime = 0;
    }
    this.current = null;
  }

  destroy() {
    this.stopAll();
    window.removeEventListener("pointerdown", this.unlock);
    window.removeEventListener("keydown", this.unlock);
  }
}
