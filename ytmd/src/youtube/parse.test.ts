import { assert, describe, it } from "@effect/vitest"
import { DateTime, Option } from "effect"
import { videoIdFromUrl } from "./domain.ts"
import { chooseTrack, parseCues, parsePublished } from "./parse.ts"

describe("videoIdFromUrl", () => {
  const parse = (path: string) =>
    Option.getOrUndefined(videoIdFromUrl(new URL(path, "http://localhost")))

  it("reads the ID from every kind of YouTube path", () => {
    for (const path of [
      "/watch?v=dQw4w9WgXcQ",
      "/watch?list=PL123&v=dQw4w9WgXcQ&t=42s",
      "/watch/?v=dQw4w9WgXcQ",
      "/shorts/dQw4w9WgXcQ",
      "/live/dQw4w9WgXcQ?si=abc",
      "/embed/dQw4w9WgXcQ",
      "/v/dQw4w9WgXcQ",
      "/dQw4w9WgXcQ",
    ]) {
      assert.strictEqual(parse(path), "dQw4w9WgXcQ", path)
    }
  })

  it("rejects paths without a valid ID", () => {
    for (const path of ["/", "/watch", "/watch?v=short", "/shorts", "/favicon.ico", "/@channel"]) {
      assert.isUndefined(parse(path), path)
    }
  })
})

describe("parsePublished", () => {
  const now = DateTime.makeUnsafe("2026-12-23T02:00:00Z")

  it("reads absolute dates, whatever comes before them", () => {
    assert.strictEqual(parsePublished("Oct 24, 2009", now), "2009-10-24")
    assert.strictEqual(parsePublished("Streamed live on Apr 3, 2013", now), "2013-04-03")
  })

  it("resolves relative times against the current time", () => {
    assert.strictEqual(parsePublished("Streamed live 3 hours ago", now), "2026-12-22")
    assert.strictEqual(parsePublished("Premiered 1 minute ago", now), "2026-12-23")
  })

  it("gives up on anything else", () => {
    assert.isUndefined(parsePublished(undefined, now))
    assert.isUndefined(parsePublished("Soon", now))
  })
})

describe("chooseTrack", () => {
  const manual = (languageCode: string) => ({ baseUrl: "", languageCode })
  const automatic = (languageCode: string) => ({ baseUrl: "", languageCode, kind: "asr" })

  it("prefers captions written by a person in the spoken language", () => {
    assert.deepStrictEqual(
      chooseTrack([manual("ar"), automatic("en"), manual("en-GB")]),
      manual("en-GB"),
    )
  })

  it("uses automatic captions over a translation", () => {
    assert.deepStrictEqual(chooseTrack([manual("ar"), automatic("en")]), automatic("en"))
  })

  it("uses the first track when none is automatic", () => {
    assert.deepStrictEqual(chooseTrack([manual("fr"), manual("en")]), manual("fr"))
    assert.isUndefined(chooseTrack([]))
  })
})

it("parseCues joins segments and drops blank events", () => {
  assert.deepStrictEqual(
    parseCues({
      events: [
        { tStartMs: 0 },
        { tStartMs: 1360, segs: [{ utf8: "hello" }, { utf8: "\nworld" }] },
        { tStartMs: 2000, segs: [{ utf8: "\n" }] },
      ],
    }),
    [{ startSeconds: 1, text: "hello world" }],
  )
})
