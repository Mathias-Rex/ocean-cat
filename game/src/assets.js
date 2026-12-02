import oceanLinerUrl from "../../assets/ocean-liner.glb?url";
// Copy of study/cat-anim/cat-swim-rigged.glb; re-copy it here after rebuilding the rig in that study.
import swimmingCatUrl from "../../assets/cat-swim-rigged.glb?url";
import rustyCatUrl from "../../assets/rusty-aquarium-cat.glb?url";
import storybookCatUrl from "../../assets/storybook-cat.glb?url";
import spriteCatUrl from "../../assets/2D-cat.png?url";
import sharkUrl from "../../assets/reef-shark.glb?url";
import seaUrchinUrl from "../../assets/sea-urchin.glb?url";
import bagUrl from "../../assets/trash-bag.glb?url";
import bottleUrl from "../../assets/trash-bottle.glb?url";
import canUrl from "../../assets/trash-can.glb?url";
import netUrl from "../../assets/trash-net.glb?url";
import phoneUrl from "../../assets/trash-phone.glb?url";
import laptopUrl from "../../assets/trash-laptop.glb?url";
import seabedRockUrl from "../../assets/seabed-rock.glb?url";
import coralReefUrl from "../../assets/coral-reef.glb?url";
import seabedStonesUrl from "../../assets/seabed-stones.glb?url";
import seabedCliffUrl from "../../assets/seabed-cliff.glb?url";
import harpoonUrl from "../../assets/harpoon.glb?url";
import harpoonSpearUrl from "../../assets/harpoon-spear.glb?url";
import gameplayMusicUrl from "../../music/gameplay.mp3?url";
import menuMusicUrl from "../../music/menu.mp3?url";
import gameOverMusicUrl from "../../music/game-over.mp3?url";

export const MODEL_URLS = Object.freeze({
  ship: oceanLinerUrl,
  cat: swimmingCatUrl,
  rustyCat: rustyCatUrl,
  storybookCat: storybookCatUrl,
  shark: sharkUrl,
  urchin: seaUrchinUrl,
  bag: bagUrl,
  bottle: bottleUrl,
  can: canUrl,
  net: netUrl,
  phone: phoneUrl,
  laptop: laptopUrl,
  seabedRock: seabedRockUrl,
  coralReef: coralReefUrl,
  seabedStones: seabedStonesUrl,
  seabedCliff: seabedCliffUrl,
  harpoon: harpoonUrl,
  harpoonSpear: harpoonSpearUrl,
});

export const TEXTURE_URLS = Object.freeze({ spriteCat: spriteCatUrl });

export const MUSIC_URLS = Object.freeze({
  gameplay: gameplayMusicUrl,
  menu: menuMusicUrl,
  gameOver: gameOverMusicUrl,
});
