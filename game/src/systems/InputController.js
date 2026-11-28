import { DEBUG } from "../config/tuning.js";

const LAYOUTS = Object.freeze({
  arrows: { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" },
  wasd: { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD" },
});

const COLLECT_KEY = "KeyE";
const FIRE_KEY = "Space";
const PAUSE_KEY = "Escape";

/** Maps the chosen keyboard layout (spec/controls.md) to gameplay intents. */
export default class InputController {
  constructor(layout, { onPause = () => {}, onToggleDebug = () => {}, onCollectReleased = () => {} } = {}) {
    this.keys = LAYOUTS[layout] ?? LAYOUTS.arrows;
    this.callbacks = { onPause, onToggleDebug, onCollectReleased };
    this.state = { up: false, down: false, left: false, right: false, collect: false };
    this.firePressed = false;

    this.onKeyDown = (event) => this.keyDown(event);
    this.onKeyUp = (event) => this.keyUp(event);
    this.onBlur = () => this.release();
    this.onVisibilityChange = () => { if (document.hidden) this.release(); };
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("visibilitychange", this.onVisibilityChange);
  }

  keyDown(event) {
    for (const [intent, code] of Object.entries(this.keys)) if (event.code === code) this.state[intent] = true;
    if (event.code === COLLECT_KEY) this.state.collect = true;
    if (event.code === FIRE_KEY) {
      // Keeps Space from also activating a focused menu button.
      event.preventDefault();
      if (!event.repeat) this.firePressed = true;
    }
    if (event.code === PAUSE_KEY && !event.repeat) this.callbacks.onPause();
    if (event.code === DEBUG.toggleKey) {
      event.preventDefault();
      if (!event.repeat) this.callbacks.onToggleDebug();
    }
  }

  keyUp(event) {
    for (const [intent, code] of Object.entries(this.keys)) if (event.code === code) this.state[intent] = false;
    if (event.code === COLLECT_KEY) {
      this.state.collect = false;
      this.callbacks.onCollectReleased();
    }
  }

  consumeFire() {
    const pressed = this.firePressed;
    this.firePressed = false;
    return pressed;
  }

  // Key-up events are lost while the window is unfocused, so clear held input to avoid stuck movement.
  release() {
    for (const intent of Object.keys(this.state)) this.state[intent] = false;
    this.firePressed = false;
    this.callbacks.onCollectReleased();
  }

  destroy() {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
  }
}
