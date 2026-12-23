/** Entry point on Cloudflare Workers: the same routes as `./serve.ts`, behind the edge cache. */
import { Layer, Option } from "effect"
import { HttpRouter, HttpServer } from "effect/http"
import { Routes, wantsPlainText } from "./routes.ts"
import { videoIdFromUrl } from "./youtube/domain.ts"

// The parts of the Workers runtime used here; its full types clash with Bun's.
declare const caches: {
  readonly default: {
    match(key: string): Promise<Response | undefined>
    put(key: string, response: Response): Promise<void>
  }
}
interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void
}

const { handler } = HttpRouter.toWebHandler(Routes.pipe(Layer.provide(HttpServer.layerServices)))

/** One entry per video and content type, however the URL was written: this cache ignores `vary`. */
const cacheKey = (request: Request): string | undefined => {
  const url = new URL(request.url)
  if (request.method !== "GET") return undefined
  return Option.match(videoIdFromUrl(url), {
    onNone: () => undefined,
    onSome: (id) =>
      `${url.origin}/watch?v=${id}&plain=${wantsPlainText(request.headers.get("accept"))}`,
  })
}

export default {
  async fetch(request: Request, _env: unknown, context: ExecutionContext): Promise<Response> {
    const key = cacheKey(request)
    if (key === undefined) return handler(request)
    const cached = await caches.default.match(key)
    if (cached !== undefined) return cached
    const response = await handler(request)
    // `put` obeys `cache-control`, so `no-store` responses are not kept.
    if (response.status === 200)
      context.waitUntil(caches.default.put(key, response.clone() as Response))
    return response
  },
}
