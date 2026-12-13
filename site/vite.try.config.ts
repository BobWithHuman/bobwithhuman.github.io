import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { resolve } from "node:path";

// The full-screen demo (try.html) as one file, copied to ../try/index.html by `npm run ship`.
export default defineConfig({
  plugins: [viteSingleFile()],
  resolve: { alias: { "@": resolve(import.meta.dirname, "src") } },
  build: { target: "es2020", outDir: "dist-try", assetsInlineLimit: 100000000, rollupOptions: { input: resolve(import.meta.dirname, "try.html") } },
});
