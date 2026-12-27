import { defineConfig } from "vitest/config";

/* Node-environment tests: the pure utilities (panchang, festivals, calendar,
   diya) and the router. No DOM needed, so none is provided — a test that passes
   here cannot have accidentally depended on browser globals. */
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.js", "tests/**/*.test.js"],
    reporters: ["default"],
  },
});
