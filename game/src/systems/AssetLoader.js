import { SRGBColorSpace, TextureLoader } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MODEL_URLS, TEXTURE_URLS } from "../assets.js";

export default class AssetLoader {
  static async loadAll(onProgress = () => {}) {
    const loader = new GLTFLoader();
    const textureLoader = new TextureLoader();
    const entries = [...Object.entries(MODEL_URLS), ...Object.entries(TEXTURE_URLS)];
    let completed = 0;
    const assets = {};
    const failures = [];

    await Promise.all(
      entries.map(([key, url]) => {
        const isTexture = Object.hasOwn(TEXTURE_URLS, key);
        return new Promise((resolve) => {
          const onLoad = (asset) => {
            if (isTexture) asset.colorSpace = SRGBColorSpace;
            assets[key] = asset;
            completed += 1;
            onProgress(completed / entries.length, key, null);
            resolve();
          };
          const onError = (error) => {
            failures.push({ key, error });
            completed += 1;
            onProgress(completed / entries.length, key, error);
            resolve();
          };
          if (isTexture) {
            textureLoader.load(url, onLoad, undefined, onError);
          } else {
            loader.load(
              url,
              onLoad,
              undefined,
              onError,
            );
          }
        });
      }),
    );

    return { assets, failures };
  }
}
