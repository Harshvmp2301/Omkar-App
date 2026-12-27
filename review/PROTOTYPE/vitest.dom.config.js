import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

/* DOM-environment tests: component wiring and user interaction — the language
   switcher, the hero CTAs, the calendar download. These need a real event
   pipeline, which server rendering does not provide. */
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "happy-dom",
    include: ["src/**/*.test.jsx", "tests/**/*.test.jsx"],
    globals: true,
  },
});
