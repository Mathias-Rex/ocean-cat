import Phaser from "phaser";
import StorybookCatScene from "./scenes/StorybookCatScene.js";
import "./style.css";

new Phaser.Game({
  type: Phaser.HEADLESS,
  parent: "phaser-runtime",
  width: 1280,
  height: 760,
  banner: false,
  audio: {
    noAudio: true,
  },
  fps: {
    target: 60,
    forceSetTimeOut: false,
  },
  scene: [StorybookCatScene],
});
