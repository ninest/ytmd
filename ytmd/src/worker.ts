/** Entry point on Cloudflare Workers: the same routes as `./serve.ts`, behind the edge cache. */
import { Layer, Option } from "effect"
import { HttpRouter, HttpServer } from "effect/http"
import { contentTypeFor, Routes } from "./routes.ts"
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

/** One entry per video, however the URL was written and whatever content type is wanted. */
const cacheKey = (request: Request): string | undefined => {
  const url = new URL(request.url)
  if (request.method !== "GET") return undefined
  return Option.match(videoIdFromUrl(url), {
    onNone: () => undefined,
    onSome: (id) => `${url.origin}/watch?v=${id}`,
  })
}

export default {
  async fetch(request: Request, _env: unknown, context: ExecutionContext): Promise<Response> {
    const key = cacheKey(request)
    if (key === undefined) return handler(request)
    const cached = await caches.default.match(key)
    if (cached !== undefined) {
      const headers = new Headers(cached.headers)
      headers.set("content-type", contentTypeFor(request.headers.get("accept")))
      return new Response(cached.body, { status: cached.status, headers })
    }
    const response = await handler(request)
    // `put` obeys `cache-control`, so `no-store` responses are not kept.
    if (response.status === 200) {
      context.waitUntil(caches.default.put(key, response.clone() as Response))
    }
    return response
  },
}
