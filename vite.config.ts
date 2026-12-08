import { defineConfig } from "vite";
import solid from "@solidjs/vite-plugin";

export default defineConfig({
  plugins: [solid()],
  build: {
    rollupOptions: {
      // Two entry points: the Regie (operator) and the Tafel (display).
      input: { regie: "index.html", tafel: "tafel.html" },
    },
  },
});
