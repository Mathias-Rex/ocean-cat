import Phaser from "phaser";
import "./styles/game.css";
import "./styles/canvas.css";
import "./styles/fullscreen.css";
import AssetLoader from "./systems/AssetLoader.js";
import AudioManager from "./systems/AudioManager.js";
import GameUi from "./ui/GameUi.js";
import { APP_KEY, BootScene, MenuScene, PlayScene, PreloadScene } from "./scenes/GameScenes.js";

const audio = new AudioManager();
const app = {
  models: {},
  loadFailures: [],
  audio,
  ui: new GameUi(
    document.querySelector("#ui-root"),
    document.querySelector("#toast-region"),
    audio,
    document.querySelector("#damage-flash"),
  ),
  loadAssets: (progress) => AssetLoader.loadAll(progress),
};

// Phaser only provides the scene lifecycle and game loop; Three.js renders and the DOM hosts the UI.
const game = new Phaser.Game({
  type: Phaser.HEADLESS,
  parent: "phaser-runtime",
  width: 1,
  height: 1,
  backgroundColor: "#082b39",
  banner: false,
  fps: { target: 60, forceSetTimeOut: false },
  scene: [BootScene, PreloadScene, MenuScene, PlayScene],
});
game.registry.set(APP_KEY, app);
// Dev-only handle for inspecting the running game from the browser console.
if (import.meta.env.DEV) window.__oceanCatGame = game;

window.addEventListener(
  "beforeunload",
  () => {
    audio.destroy();
    game.destroy(true);
  },
  { once: true },
);
