import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));
const repositoryRoot = resolve(projectRoot, "..", "..");

export default defineConfig({
  base: "./",
  server: {
    fs: {
      allow: [repositoryRoot],
    },
  },
});
