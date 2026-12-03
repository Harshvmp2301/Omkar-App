import { defineConfig } from "vitest/config";

// Standalone config: unit tests are pure Node (no React transform needed),
// and keeping vitest out of vite.config.js means the dev server never
// restarts when tests change.
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.{js,jsx}", "tests/**/*.test.{js,jsx}"],
    /* Round 81: the include pattern above reaches tests/dom/ too, and a DOM
       interaction test run in the node environment fails on its first render —
       there is no document. The tier is therefore excluded HERE and run by its
       own config (tests/dom/vitest.config.js), which `npm test` invokes
       second. This is the one and only change to this file in round 81: the
       environment, the include pattern, the absence of setupFiles and the
       55-file/720-test collection are all exactly as they were. The defaults
       are spelled out because vitest REPLACES `exclude` rather than extending
       it — dropping node_modules would have the suite collecting its own
       dependencies. tests/round81-dom-tier-guards.test.js pins this separation. */
    exclude: [
      "**/node_modules/**",
      "**/dist/**",
      "**/cypress/**",
      "**/.{idea,git,cache,output,temp}/**",
      "**/{karma,rollup,webpack,vite,vitest,jest,ava,babel,nyc,cypress,tsup,build,eslint,prettier}.config.*",
      "tests/dom/**",
    ],
  },
});
