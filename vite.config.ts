import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/tiled-map-constructor/",
  plugins: [react()],
  server: {
    port: 5173,
  },
});