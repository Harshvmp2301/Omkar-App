import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Prototype-only server config. Binds 0.0.0.0 and accepts any Host header so
// the sandbox preview proxy can reach it. This file never leaves the prototype.
export default defineConfig({
  plugins: [react()],
  /* Pin the dependency optimizer. With no `include` list, Vite discovers react
     and react-dom on first request and RE-OPTIMIZES mid-session, minting a new
     browserHash. Any client still holding the previous index.html then asks for
     ?v=<old> module URLs; through the sandbox's https proxy the websocket reload
     that would normally rescue it does not arrive, and the visitor is left with
     an empty #root — a white page. Listing every entry up front means the
     optimizer runs once, at boot, and one browserHash serves everyone. */
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-dom/client",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
    ],
  },
  server: {
    // The validation harness writes files into _harness/. Ignoring it means
    // generating a report can never reload the preview someone is looking at.
    watch: { ignored: ["**/_harness/**", "**/dist/**"] }, host: "0.0.0.0", port: 5173, strictPort: true, allowedHosts: true },
  preview: { host: "0.0.0.0", port: 5173, allowedHosts: true },
  build: { outDir: "dist" },
});
