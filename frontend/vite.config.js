import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./src/setupTests.js",
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    watch: { usePolling: true },
    proxy: {
      "/api": { target: "http://api:8000", changeOrigin: false },
      "/sanctum": { target: "http://api:8000", changeOrigin: false },
      "/up": { target: "http://api:8000", changeOrigin: false },
    },
  },
});
