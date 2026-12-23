/** Fetches a video's metadata and transcript from YouTube, without an API key. */
import { Context, DateTime, Effect, Layer, Schedule, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { type Transcript, type Video, type VideoId, VideoNotFound, YouTubeError } from "./domain.ts"
import { NextResponse, PlayerResponse, plainText, TimedText } from "./innertube.ts"
import { chooseTrack, parseCues, parseMetadata } from "./parse.ts"

/**
 * `WEB` carries the metadata and is never challenged. `ANDROID` returns caption URLs that work
 * without a browser-made token, which `WEB` ones need.
 */
const clients = {
  web: { clientName: "WEB", clientVersion: "2.20251201.00.00", hl: "en", gl: "US" },
  android: { clientName: "ANDROID", clientVersion: "20.10.38", hl: "en", gl: "US" },
}

/**
 * YouTube wouldn't let us play the video. Usually it asked for proof that we're not a bot, which
 * depends on the IP the request left from. A Worker keeps one IP per invocation, so retrying here
 * never helps, but a new request to us may.
 */
class PlaybackRefused extends Schema.TaggedError<PlaybackRefused>()("PlaybackRefused", {
  message: Schema.String,
}) {}

export class YouTube extends Context.Service<
  YouTube,
  {
    getVideo(id: VideoId): Effect.Effect<Video, VideoNotFound | YouTubeError>
  }
>()("ytmd/youtube/YouTube") {
  static readonly layerNoDeps = Layer.effect(
    YouTube,
    Effect.gen(function* () {
      const client = (yield* HttpClient.HttpClient).pipe(
        HttpClient.filterStatusOk,
        HttpClient.retryTransient({ schedule: Schedule.exponential("200 millis"), times: 2 }),
      )

      const innertube = (endpoint: string, clientInfo: typeof clients.web, videoId: VideoId) =>
        HttpClientRequest.post(`https://www.youtube.com/youtubei/v1/${endpoint}`).pipe(
          HttpClientRequest.setUrlParams({ prettyPrint: "false" }),
          HttpClientRequest.bodyJsonUnsafe({ context: { client: clientInfo }, videoId }),
          client.execute,
        )

      const getMetadata = Effect.fn("YouTube.getMetadata")(function* (id: VideoId) {
        const response = yield* innertube("next", clients.web, id).pipe(
          Effect.flatMap(HttpClientResponse.schemaBodyJson(NextResponse)),
          Effect.timeout("10 seconds"),
          Effect.mapError((cause) => new YouTubeError({ cause })),
        )
        const metadata = parseMetadata(response, yield* DateTime.now)
        if (metadata === undefined) return yield* new VideoNotFound({ id })
        return metadata
      })

      const getPlayer = Effect.fn("YouTube.getPlayer")(function* (id: VideoId) {
        const player = yield* innertube("player", clients.android, id).pipe(
          Effect.flatMap(HttpClientResponse.schemaBodyJson(PlayerResponse)),
        )
        const { reason, status } = player.playabilityStatus
        if (status === "LOGIN_REQUIRED")
          return yield* new PlaybackRefused({ message: reason ?? status })
        return player
      })

      const getTranscript = Effect.fn("YouTube.getTranscript")(function* (player: PlayerResponse) {
        const track = chooseTrack(
          player.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [],
        )
        if (track === undefined) return { _tag: "Missing" } satisfies Transcript
        const url = new URL(track.baseUrl)
        url.searchParams.set("fmt", "json3")
        const timedText = yield* client
          .get(url)
          .pipe(Effect.flatMap(HttpClientResponse.schemaBodyJson(TimedText)))
        return {
          _tag: "Available",
          track: plainText(track.name) ?? track.languageCode,
          cues: parseCues(timedText),
        } satisfies Transcript
      })

      /** Never fails: a page without its transcript is still worth returning. */
      const getPlayback = Effect.fn("YouTube.getPlayback")(function* (id: VideoId) {
        const blocked: Transcript = { _tag: "Blocked" }
        const player = yield* getPlayer(id).pipe(
          Effect.timeout("10 seconds"),
          Effect.tapError((error) => Effect.logWarning(`Player request failed: ${error.message}`)),
          Effect.orElseSucceed(() => undefined),
        )
        if (player === undefined) return { details: undefined, transcript: blocked }
        const transcript = yield* getTranscript(player).pipe(
          Effect.timeout("10 seconds"),
          Effect.tapError((error) =>
            Effect.logWarning(`Transcript request failed: ${error.message}`),
          ),
          Effect.orElseSucceed(() => blocked),
        )
        return { details: player.videoDetails, transcript }
      })

      const getVideo = Effect.fn("YouTube.getVideo")(function* (id: VideoId) {
        yield* Effect.annotateCurrentSpan({ id })
        const [metadata, { details, transcript }] = yield* Effect.all(
          [getMetadata(id), getPlayback(id)],
          { concurrency: "unbounded" },
        )
        return {
          ...metadata,
          id,
          channel: metadata.channel ?? details?.author,
          channelUrl: details?.channelId && `https://www.youtube.com/channel/${details.channelId}`,
          // The metadata's copy of the description shortens its links.
          description: details?.shortDescription ?? metadata.description,
          durationSeconds: details?.lengthSeconds,
          transcript,
        } satisfies Video
      })

      return YouTube.of({ getVideo })
    }),
  )

  static readonly layer = this.layerNoDeps.pipe(Layer.provide(FetchHttpClient.layer))
}
