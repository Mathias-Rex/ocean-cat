import { defineConfig, searchForWorkspaceRoot } from "vite";

export default defineConfig({
  base: "./",
  server: {
    fs: {
      allow: [searchForWorkspaceRoot(process.cwd()), ".."],
    },
  },
  build: {
    assetsInlineLimit: 0,
  },
  test: {
    // Pure game logic is tested in Node; DOM/WebGL code is verified in the browser.
    environment: "node",
    include: ["tests/**/*.test.js"],
  },
});
