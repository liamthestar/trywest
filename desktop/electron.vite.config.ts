import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";
import { resolve } from "node:path";

const alias = { "@west/shared": resolve(import.meta.dirname, "../shared/src") };

export default defineConfig({
  main: { resolve: { alias }, build: { externalizeDeps: false, rollupOptions: { external: ["electron"] } } },
  // A sandboxed window can only load a CommonJS preload.
  preload: { resolve: { alias }, build: { externalizeDeps: false, rollupOptions: { external: ["electron"], output: { format: "cjs", entryFileNames: "[name].cjs" } } } },
  renderer: { resolve: { alias, dedupe: ["react", "react-dom"] }, plugins: [react()] },
});
