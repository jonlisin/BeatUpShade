import { defineConfig } from "vite";
import { fileURLToPath, URL } from "node:url";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import process from "node:process";

const host = process.env.TAURI_DEV_HOST;
const root = fileURLToPath(new URL("./", import.meta.url));
// One source of truth for the version the UI shows: the package version the build was made from.
const { version } = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as { version: string };

// https://vite.dev/config/
export default defineConfig(() => ({
  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  plugins: [tailwindcss()],
  // Shown in the footer and on the About page; no runtime call or extra permission needed.
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  resolve: {
    alias: {
      "@": resolve(root, "src"),
    },
  },
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
  build: {
    // WebView2 on Windows 10/11 is evergreen Chromium: no need to transpile down to ES2019 helpers.
    target: "chrome105",
    cssTarget: "chrome105",
    sourcemap: false,
    // The bundle is opened from disk, never gzipped: reporting the gzip size only slows the build.
    reportCompressedSize: false,
    // Inline the small SVGs into the CSS/JS instead of shipping extra files.
    assetsInlineLimit: 4096,
    rollupOptions: {
      input: {
        main: resolve(root, "index.html"),
        overlay: resolve(root, "overlay.html"),
        "mini-toolbar": resolve(root, "mini-toolbar.html"),
        "preset-editor": resolve(root, "preset-editor.html"),
      },
    },
  },
}));
