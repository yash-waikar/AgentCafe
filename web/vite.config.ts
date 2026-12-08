import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// In dev, the API runs on :8080; the built dashboard is served by the server itself.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": "http://localhost:8080" } },
});
