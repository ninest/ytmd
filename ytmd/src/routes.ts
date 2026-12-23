/** Every route the service answers, for both the Bun server and the Cloudflare Worker. */
import { Effect, Layer, Option } from "effect"
import { HttpRouter, type HttpServerRequest, HttpServerResponse } from "effect/http"
import { ApiRoutes } from "./api/handlers.ts"
import { renderVideo } from "./markdown.ts"
import { videoIdFromUrl } from "./youtube/domain.ts"
import { YouTube } from "./youtube/YouTube.ts"

const usage = `# YTMD

Get a YouTube video as Markdown: in its URL, replace \`www.youtube.com\` with \`ytmd.misc.page\`.

    https://ytmd.misc.page/watch?v=dQw4w9WgXcQ

\`/shorts/<id>\`, \`/live/<id>\`, \`/embed/<id>\` and \`/<id>\` work too.
`

/** Browsers may download `text/markdown` instead of showing it, so they get plain text. */
export const wantsPlainText = (accept: string | undefined | null): boolean =>
  accept?.includes("text/html") ?? false

const VideoRoutes = HttpRouter.use(
  Effect.fnUntraced(function* (router) {
    const youtube = yield* YouTube

    yield* router.add(
      "GET",
      "/*",
      Effect.fnUntraced(function* (request: HttpServerRequest.HttpServerRequest) {
        const markdown = (body: string, status: number, cacheControl: string) =>
          HttpServerResponse.text(body, {
            status,
            contentType: `${wantsPlainText(request.headers.accept) ? "text/plain" : "text/markdown"}; charset=utf-8`,
            headers: { "cache-control": cacheControl, vary: "accept" },
          })

        const url = new URL(request.url, "http://localhost")
        if (url.pathname === "/") return markdown(usage, 200, "public, max-age=3600")
        const id = videoIdFromUrl(url)
        if (Option.isNone(id)) {
          return markdown(`No YouTube video ID in this URL.\n\n${usage}`, 404, "no-store")
        }

        return yield* youtube.getVideo(id.value).pipe(
          Effect.map((video) =>
            markdown(
              renderVideo(video),
              200,
              // Try again next time for a transcript YouTube withheld.
              video.transcript._tag === "Blocked"
                ? "no-store"
                : "public, max-age=300, s-maxage=86400",
            ),
          ),
          Effect.catchTags({
            VideoNotFound: () =>
              Effect.succeed(
                markdown("This video is private or doesn't exist.\n", 404, "no-store"),
              ),
            YouTubeError: (error) =>
              Effect.logError("YouTube request failed", error).pipe(
                Effect.as(
                  markdown("YouTube didn't respond properly. Try again.\n", 502, "no-store"),
                ),
              ),
          }),
        )
      }),
    )
  }),
)

/** Needs a `YouTube`, so tests can supply their own. */
export const RoutesNoDeps = Layer.mergeAll(ApiRoutes, VideoRoutes)

export const Routes = RoutesNoDeps.pipe(Layer.provide(YouTube.layer))
