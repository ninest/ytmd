import { assert, describe, it } from "@effect/vitest"
import { Schema } from "effect"
import { formatTimestamp, renderVideo } from "./markdown.ts"
import { type Video, VideoId } from "./youtube/domain.ts"

const video: Video = {
  id: Schema.decodeSync(VideoId)("dQw4w9WgXcQ"),
  title: 'A "quoted": title',
  channel: "Channel",
  channelUrl: undefined,
  published: "2009-10-24",
  durationSeconds: 213,
  views: 10,
  likes: undefined,
  comments: undefined,
  description: "",
  transcript: { _tag: "Missing" },
}

it("formatTimestamp adds hours only when needed", () => {
  assert.deepStrictEqual([0, 65, 3665].map(formatTimestamp), ["0:00", "1:05", "1:01:05"])
})

describe("renderVideo", () => {
  it("quotes strings and leaves out unknown fields and an empty description", () => {
    assert.strictEqual(
      renderVideo(video),
      `---
title: "A \\"quoted\\": title"
channel: "Channel"
url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
published: "2009-10-24"
duration: "3:33"
views: 10
transcript: "none"
---

## Transcript

_This video has no captions._
`,
    )
  })

  it("keeps the description's lines and defuses its headings and rules", () => {
    const body = renderVideo({
      ...video,
      description: "0:00 Intro\n0:10 End\n\n# Links\n#tag\n-----\nBye",
    })
    assert.include(body, "\n0:00 Intro  \n0:10 End\n\n\\# Links  \n#tag  \n\\-----  \nBye\n")
  })
})
