/** Renders a video as Markdown with YAML front matter. */
import type { Transcript, Video } from "./youtube/domain.ts"

/** `1:05`, or `1:01:05` from an hour up. */
export const formatTimestamp = (totalSeconds: number): string => {
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = String(totalSeconds % 60).padStart(2, "0")
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`
}

/** Fields without a value are left out. Strings are JSON-quoted, which is also valid YAML. */
const frontMatter = (fields: Record<string, string | number | undefined>): string => {
  const lines = Object.entries(fields).flatMap(([key, value]) =>
    value === undefined
      ? []
      : [`${key}: ${typeof value === "string" ? JSON.stringify(value) : value}`],
  )
  return ["---", ...lines, "---"].join("\n")
}

/** Keeps the author's line breaks, and stops their text from making headings or rules. */
const renderDescription = (description: string): string =>
  description
    .trim()
    .replace(/^(\s*)(#{1,6}(?:\s|$)|[-=]+\s*$)/gm, "$1\\$2")
    .replace(/(\S)[^\S\n]*\n(?=[^\n]*\S)/g, "$1  \n")

const describeTrack = (transcript: Transcript): string => {
  switch (transcript._tag) {
    case "Available":
      return transcript.track
    case "Missing":
      return "none"
    case "Blocked":
      return "unavailable"
  }
}

const renderTranscript = (transcript: Transcript): string => {
  switch (transcript._tag) {
    case "Available":
      return transcript.cues
        .map((cue) => `- **${formatTimestamp(cue.startSeconds)}** ${cue.text}`)
        .join("\n")
    case "Missing":
      return "_This video has no captions._"
    case "Blocked":
      return "_YouTube didn't return the transcript this time. Reload to try again._"
  }
}

export const renderVideo = (video: Video): string =>
  [
    frontMatter({
      title: video.title,
      channel: video.channel,
      channel_url: video.channelUrl,
      url: `https://www.youtube.com/watch?v=${video.id}`,
      published: video.published,
      duration:
        video.durationSeconds === undefined ? undefined : formatTimestamp(video.durationSeconds),
      views: video.views,
      likes: video.likes,
      comments: video.comments,
      transcript: describeTrack(video.transcript),
    }),
    renderDescription(video.description),
    "## Transcript",
    renderTranscript(video.transcript),
  ]
    .filter((section) => section !== "")
    .join("\n\n")
    .concat("\n")
