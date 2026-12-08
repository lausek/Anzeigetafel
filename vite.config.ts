import { defineConfig } from "vite";
import solid from "@solidjs/vite-plugin";

export default defineConfig({
  plugins: [solid()],
  // Relative asset paths, so the build works under any path (e.g. GitHub Pages at /Anzeigetafel/).
  base: "./",
  build: {
    rollupOptions: {
      // Two entry points: the Regie (operator) and the Anzeigetafel (display).
      input: { regie: "index.html", anzeigetafel: "anzeigetafel.html" },
    },
  },
});
