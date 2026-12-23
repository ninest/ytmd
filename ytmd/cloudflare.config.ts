import { defineConfig } from "cf/config"

// Production: https://ytmd.misc.page
export default defineConfig({
  worker: {
    name: "ytmd",
    entrypoint: "./src/worker.ts",
    compatibilityDate: "2026-12-01",
    workersDev: false,
    observability: { enabled: true },
    domains: ["ytmd.misc.page"],
  },
})
