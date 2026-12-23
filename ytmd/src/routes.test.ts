import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { HttpClient, HttpClientResponse, HttpRouter, HttpServer } from "effect/http"
import { RoutesNoDeps } from "./routes.ts"
import next from "./youtube/fixtures/next.json"
import nextNotFound from "./youtube/fixtures/next-not-found.json"
import player from "./youtube/fixtures/player.json"
import timedText from "./youtube/fixtures/timedtext.json"
import { YouTube } from "./youtube/YouTube.ts"

const botCheck = {
  playabilityStatus: { status: "LOGIN_REQUIRED", reason: "Sign in to confirm you’re not a bot" },
}

interface Replies {
  readonly next?: unknown
  /** One per attempt; the last repeats. */
  readonly player?: ReadonlyArray<unknown>
  readonly status?: number
}

/** Requests `path` from the real routes and service, with canned replies in YouTube's place. */
const request = Effect.fnUntraced(function* (
  path: string,
  replies: Replies = {},
  headers: Record<string, string> = {},
) {
  const requests: Array<string> = []
  const players = [...(replies.player ?? [player])]
  const http = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((clientRequest, url) =>
      Effect.sync(() => {
        requests.push(url.href)
        const body = url.pathname.endsWith("/next")
          ? (replies.next ?? next)
          : url.pathname.endsWith("/player")
            ? players.length > 1
              ? players.shift()
              : players[0]
            : timedText
        return HttpClientResponse.fromWeb(
          clientRequest,
          Response.json(body, { status: replies.status ?? 200 }),
        )
      }),
    ),
  )
  const { handler, dispose } = HttpRouter.toWebHandler(
    RoutesNoDeps.pipe(
      Layer.provide(YouTube.layerNoDeps),
      Layer.provide(http),
      Layer.provide(HttpServer.layerServices),
    ),
    { disableLogger: true },
  )
  yield* Effect.addFinalizer(() => Effect.promise(dispose))
  const response = yield* Effect.promise(() =>
    handler(new Request(`http://localhost${path}`, { headers })),
  )
  return { response, body: yield* Effect.promise(() => response.text()), requests }
})

describe("video pages", () => {
  it.effect("renders front matter, the description, then the transcript", () =>
    Effect.gen(function* () {
      const { body, requests, response } = yield* request("/watch?v=dQw4w9WgXcQ")
      assert.strictEqual(response.status, 200)
      assert.strictEqual(response.headers.get("content-type"), "text/markdown; charset=utf-8")
      assert.include(response.headers.get("cache-control"), "s-maxage")
      assert.isTrue(
        body.startsWith(`---
title: "Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)"
channel: "Rick Astley"
channel_url: "https://www.youtube.com/channel/UCuAXFkgsw1L7xaCfnd5JJOw"
url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
published: "2009-10-24"
duration: "3:33"
views: 1849136147
likes: 19598651
comments: "2.4M"
transcript: "English"
---

The official video for`),
        body.slice(0, 600),
      )
      assert.isTrue(
        body.endsWith(`

## Transcript

- **0:01** [♪♪♪]
- **0:18** ♪ We're no strangers to love ♪
- **0:22** ♪ You know the rules and so do I ♪
- **0:27** ♪ A full commitment's what I'm thinking of ♪
`),
        body.slice(-400),
      )
      const captions = requests.filter((url) => url.includes("/api/timedtext"))
      assert.deepStrictEqual(captions, [
        "https://www.youtube.com/api/timedtext?v=dQw4w9WgXcQ&lang=en&fmt=json3",
      ])
    }),
  )

  it.effect("sends plain text to browsers", () =>
    Effect.gen(function* () {
      const { response } = yield* request(
        "/watch?v=dQw4w9WgXcQ",
        {},
        { accept: "text/html,application/xhtml+xml" },
      )
      assert.strictEqual(response.headers.get("content-type"), "text/plain; charset=utf-8")
    }),
  )

  it.live("retries YouTube's bot check", () =>
    Effect.gen(function* () {
      const { body } = yield* request("/watch?v=dQw4w9WgXcQ", { player: [botCheck, player] })
      assert.include(body, "We're no strangers to love")
    }),
  )

  it.live(
    "still returns the metadata, uncached, when the bot check persists",
    () =>
      Effect.gen(function* () {
        const { body, response } = yield* request("/watch?v=dQw4w9WgXcQ", { player: [botCheck] })
        assert.strictEqual(response.status, 200)
        assert.strictEqual(response.headers.get("cache-control"), "no-store")
        assert.include(body, 'transcript: "unavailable"')
        assert.include(body, "likes: 19598651")
        assert.include(body, "The official video for")
      }),
    15_000,
  )

  it.effect("says so when a video has no captions", () =>
    Effect.gen(function* () {
      const { body } = yield* request("/watch?v=dQw4w9WgXcQ", {
        player: [{ ...player, captions: undefined }],
      })
      assert.include(body, 'transcript: "none"')
      assert.include(body, "_This video has no captions._")
    }),
  )

  it.effect("answers 404 for a video that doesn't exist", () =>
    Effect.gen(function* () {
      const { response } = yield* request("/watch?v=aaaaaaaaaaa", { next: nextNotFound })
      assert.strictEqual(response.status, 404)
    }),
  )

  it.live("answers 502 when YouTube fails", () =>
    Effect.gen(function* () {
      const { response } = yield* request("/watch?v=dQw4w9WgXcQ", { status: 500 })
      assert.strictEqual(response.status, 502)
    }),
  )
})

it.effect("explains itself at / and for URLs without a video", () =>
  Effect.gen(function* () {
    const home = yield* request("/")
    assert.strictEqual(home.response.status, 200)
    assert.include(home.body, "ytmd.misc.page")
    const other = yield* request("/@channel")
    assert.strictEqual(other.response.status, 404)
    assert.deepStrictEqual(other.requests, [])
  }),
)

it.effect("keeps the API beside the catch-all route", () =>
  Effect.gen(function* () {
    const { body } = yield* request("/api/health")
    assert.strictEqual(body, '{"status":"ok"}')
  }),
)
