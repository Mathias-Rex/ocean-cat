import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MODEL_URLS } from "../assets.js";

export default class AssetLoader {
  static async loadAll(onProgress = () => {}) {
    const loader = new GLTFLoader();
    const entries = Object.entries(MODEL_URLS);
    let completed = 0;
    const assets = {};
    const failures = [];

    await Promise.all(
      entries.map(
        ([key, url]) =>
          new Promise((resolve) => {
            loader.load(
              url,
              (gltf) => {
                assets[key] = gltf;
                completed += 1;
                onProgress(completed / entries.length, key, null);
                resolve();
              },
              undefined,
              (error) => {
                failures.push({ key, error });
                completed += 1;
                onProgress(completed / entries.length, key, error);
                resolve();
              },
            );
          }),
      ),
    );

    return { assets, failures };
  }
}
