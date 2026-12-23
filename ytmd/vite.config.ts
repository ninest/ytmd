/** Builds the Cloudflare Worker for `cf deploy`. Tests use `vitest.config.ts`; the Bun server doesn't use Vite. */
import { cloudflare } from "@cloudflare/vite-plugin"
import { defineConfig } from "vite"

export default defineConfig({ plugins: [cloudflare()] })
