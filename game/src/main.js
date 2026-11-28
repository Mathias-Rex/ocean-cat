import Phaser from "phaser";
import "./styles/game.css";
import "./styles/canvas.css";
import "./styles/fullscreen.css";
import AssetLoader from "./systems/AssetLoader.js";
import AudioManager from "./systems/AudioManager.js";
import GameUi from "./ui/GameUi.js";
import { BootScene, MenuScene, PlayScene, PreloadScene } from "./scenes/GameScenes.js";

const app = {
  models: {},
  actions: {},
  runSettings: null,
  loadAssets: (progress) => AssetLoader.loadAll(progress),
};
app.audio = new AudioManager();
app.ui = new GameUi(document.querySelector("#ui-root"), document.querySelector("#toast-region"), app.actions, app.audio);
window.oceanCatApp = app;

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
app.game = game;

window.addEventListener("beforeunload", () => { app.audio.destroy(); game.destroy(true); }, { once: true });
