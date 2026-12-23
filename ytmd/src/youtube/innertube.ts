/**
 * The parts we read of YouTube's undocumented "InnerTube" responses. Nearly everything is optional
 * because YouTube omits what a video lacks and moves fields without notice.
 */
import { Schema } from "effect"

const optional = Schema.optionalKey

/** YouTube's text type: plain, or split into runs. */
const Text = Schema.Struct({
  simpleText: optional(Schema.String),
  runs: optional(Schema.Array(Schema.Struct({ text: Schema.String }))),
})

export const plainText = (text: typeof Text.Type | undefined): string | undefined =>
  text?.simpleText ?? text?.runs?.map((run) => run.text).join("")

/** The like button, whose accessibility text is the only place with an exact count. */
export const LikeButton = Schema.Struct({
  segmentedLikeDislikeButtonViewModel: Schema.Struct({
    likeButtonViewModel: Schema.Struct({
      likeButtonViewModel: Schema.Struct({
        toggleButtonViewModel: Schema.Struct({
          toggleButtonViewModel: Schema.Struct({
            defaultButtonViewModel: Schema.Struct({
              buttonViewModel: Schema.Struct({ accessibilityText: Schema.String }),
            }),
          }),
        }),
      }),
    }),
  }),
})

const PrimaryInfo = Schema.Struct({
  title: optional(Text),
  dateText: optional(Text),
  viewCount: optional(
    Schema.Struct({
      videoViewCountRenderer: optional(Schema.Struct({ viewCount: optional(Text) })),
    }),
  ),
  videoActions: optional(
    Schema.Struct({
      menuRenderer: optional(
        Schema.Struct({ topLevelButtons: optional(Schema.Array(Schema.Unknown)) }),
      ),
    }),
  ),
})

const SecondaryInfo = Schema.Struct({
  owner: optional(
    Schema.Struct({
      videoOwnerRenderer: optional(
        Schema.Struct({
          title: optional(Text),
          /** Replaces `title` on videos by several channels. */
          attributedTitle: optional(Schema.Struct({ content: Schema.String })),
        }),
      ),
    }),
  ),
  attributedDescription: optional(Schema.Struct({ content: Schema.String })),
})

/** `POST /youtubei/v1/next`: the watch page's metadata. */
export const NextResponse = Schema.Struct({
  contents: optional(
    Schema.Struct({
      twoColumnWatchNextResults: optional(
        Schema.Struct({
          results: Schema.Struct({
            results: Schema.Struct({
              contents: optional(
                Schema.Array(
                  Schema.Struct({
                    videoPrimaryInfoRenderer: optional(PrimaryInfo),
                    videoSecondaryInfoRenderer: optional(SecondaryInfo),
                  }),
                ),
              ),
            }),
          }),
        }),
      ),
    }),
  ),
  engagementPanels: optional(
    Schema.Array(
      Schema.Struct({
        engagementPanelSectionListRenderer: optional(
          Schema.Struct({
            panelIdentifier: optional(Schema.String),
            header: optional(
              Schema.Struct({
                engagementPanelTitleHeaderRenderer: optional(
                  Schema.Struct({ contextualInfo: optional(Text) }),
                ),
              }),
            ),
          }),
        ),
      }),
    ),
  ),
})
export type NextResponse = typeof NextResponse.Type

const CaptionTrack = Schema.Struct({
  baseUrl: Schema.String,
  name: optional(Text),
  languageCode: Schema.String,
  /** `asr` marks automatic speech recognition. */
  kind: optional(Schema.String),
})
export type CaptionTrack = typeof CaptionTrack.Type

/** `POST /youtubei/v1/player`: playback details, including where the captions are. */
export const PlayerResponse = Schema.Struct({
  playabilityStatus: Schema.Struct({ status: Schema.String, reason: optional(Schema.String) }),
  videoDetails: optional(
    Schema.Struct({
      channelId: optional(Schema.String),
      author: optional(Schema.String),
      lengthSeconds: optional(Schema.FiniteFromString),
      shortDescription: optional(Schema.String),
    }),
  ),
  captions: optional(
    Schema.Struct({
      playerCaptionsTracklistRenderer: optional(
        Schema.Struct({ captionTracks: optional(Schema.Array(CaptionTrack)) }),
      ),
    }),
  ),
})
export type PlayerResponse = typeof PlayerResponse.Type

/** A caption track fetched with `fmt=json3`. */
export const TimedText = Schema.Struct({
  events: optional(
    Schema.Array(
      Schema.Struct({
        tStartMs: optional(Schema.Finite),
        segs: optional(Schema.Array(Schema.Struct({ utf8: optional(Schema.String) }))),
      }),
    ),
  ),
})
export type TimedText = typeof TimedText.Type
