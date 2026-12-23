/** What a video looks like once YouTube's own response shapes are out of the way. */
import { type Option, Schema } from "effect"

export const VideoId = Schema.String.check(Schema.isPattern(/^[\w-]{11}$/)).pipe(
  Schema.brand("VideoId"),
)
export type VideoId = typeof VideoId.Type

const decodeVideoId = Schema.decodeUnknownOption(VideoId)
const pathPrefixes = new Set(["shorts", "live", "embed", "v"])

/** Reads the video ID from a YouTube path: `/watch?v=ID`, `/shorts/ID`, `/live/ID`, `/embed/ID`, `/v/ID` or `/ID`. */
export const videoIdFromUrl = (url: URL): Option.Option<VideoId> => {
  const [first, second] = url.pathname.split("/").filter((segment) => segment !== "")
  if (first === "watch") return decodeVideoId(url.searchParams.get("v"))
  return decodeVideoId(first !== undefined && pathPrefixes.has(first) ? second : first)
}

export interface Cue {
  readonly startSeconds: number
  readonly text: string
}

/** `Missing`: the video has no captions. `Blocked`: YouTube would not hand them over this time. */
export type Transcript =
  | { readonly _tag: "Available"; readonly track: string; readonly cues: ReadonlyArray<Cue> }
  | { readonly _tag: "Missing" }
  | { readonly _tag: "Blocked" }

export interface Video {
  readonly id: VideoId
  readonly title: string
  readonly channel: string | undefined
  readonly channelUrl: string | undefined
  /** `YYYY-MM-DD`. */
  readonly published: string | undefined
  readonly durationSeconds: number | undefined
  readonly views: number | undefined
  readonly likes: number | undefined
  /** As YouTube shows it: exact when small, rounded ("2.4M") when large. It publishes no exact figure. */
  readonly comments: string | undefined
  readonly description: string
  readonly transcript: Transcript
}

export class VideoNotFound extends Schema.TaggedError<VideoNotFound>()("VideoNotFound", {
  id: VideoId,
}) {}

export class YouTubeError extends Schema.TaggedError<YouTubeError>()("YouTubeError", {
  cause: Schema.Defect(),
}) {}
