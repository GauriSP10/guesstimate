import { defineConfig } from "vite";

// Two entry points: the popup page and the background service worker.
// Everything in /public (manifest.json, fonts) is copied to dist/ as-is.
// Paths are relative to the project root (no Node imports needed).
export default defineConfig({
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2022",
    rollupOptions: {
      input: {
        popup: "popup.html",
        "service-worker": "src/background/service-worker.ts",
      },
      output: {
        // Fixed names so manifest.json can point at them.
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]",
      },
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
  },
});
