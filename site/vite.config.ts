import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [react()],
  resolve: { alias: { "@west/shared": fileURLToPath(new URL("../shared/src", import.meta.url)) } },
  ssr: { noExternal: true },
});
