/** Pure translations from YouTube's responses to our own values. */
import { DateTime, Option, Schema } from "effect"
import type { Cue } from "./domain.ts"
import {
  type CaptionTrack,
  LikeButton,
  type NextResponse,
  plainText,
  type TimedText,
} from "./innertube.ts"

/** The first number in text such as "1,174 views". */
const firstInteger = (text: string | undefined): number | undefined => {
  const digits = text?.match(/\d[\d,]*/)?.[0]
  return digits === undefined ? undefined : Number(digits.replaceAll(",", ""))
}

/**
 * Turns "Oct 24, 2009", "Premiered Oct 5, 2017" or "Streamed live 3 hours ago" into `YYYY-MM-DD`.
 * YouTube only uses the relative form within the first day.
 */
export const parsePublished = (
  text: string | undefined,
  now: DateTime.DateTime,
): string | undefined => {
  const absolute = text?.match(/[A-Z][a-z]{2} \d{1,2}, \d{4}/)?.[0]
  if (absolute !== undefined) {
    return DateTime.make(`${absolute} UTC`).pipe(
      Option.map(DateTime.formatIsoDateUtc),
      Option.getOrUndefined,
    )
  }
  const [, amount, unit] = text?.match(/(\d+) (second|minute|hour)s? ago/) ?? []
  if (amount === undefined || unit === undefined) return undefined
  return DateTime.formatIsoDateUtc(DateTime.subtract(now, { [`${unit}s`]: Number(amount) }))
}

const decodeLikeButton = Schema.decodeUnknownOption(LikeButton)

/** `undefined` when the count is hidden, or the button's deeply nested shape has changed. */
const parseLikes = (buttons: ReadonlyArray<unknown>): number | undefined => {
  const button = buttons.flatMap((candidate) => Option.toArray(decodeLikeButton(candidate)))[0]
  return firstInteger(
    button?.segmentedLikeDislikeButtonViewModel.likeButtonViewModel.likeButtonViewModel
      .toggleButtonViewModel.toggleButtonViewModel.defaultButtonViewModel.buttonViewModel
      .accessibilityText,
  )
}

/** The video's metadata, or `undefined` when YouTube has no such video. */
export const parseMetadata = (response: NextResponse, now: DateTime.DateTime) => {
  const contents = response.contents?.twoColumnWatchNextResults?.results.results.contents ?? []
  const primary = contents.find((item) => item.videoPrimaryInfoRenderer)?.videoPrimaryInfoRenderer
  const secondary = contents.find(
    (item) => item.videoSecondaryInfoRenderer,
  )?.videoSecondaryInfoRenderer
  const title = plainText(primary?.title)
  if (primary === undefined || title === undefined) return undefined

  const owner = secondary?.owner?.videoOwnerRenderer
  const comments = response.engagementPanels?.find(
    (panel) =>
      panel.engagementPanelSectionListRenderer?.panelIdentifier ===
      "engagement-panel-comments-section",
  )?.engagementPanelSectionListRenderer

  return {
    title,
    channel: plainText(owner?.title) ?? owner?.attributedTitle?.content,
    published: parsePublished(plainText(primary.dateText), now),
    views: firstInteger(plainText(primary.viewCount?.videoViewCountRenderer?.viewCount)),
    likes: parseLikes(primary.videoActions?.menuRenderer?.topLevelButtons ?? []),
    comments: plainText(comments?.header?.engagementPanelTitleHeaderRenderer?.contextualInfo),
    description: secondary?.attributedDescription?.content ?? "",
  }
}

/**
 * Picks captions in the language spoken, which the automatic track reveals, preferring ones
 * written by a person. Without an automatic track, YouTube's first track is the best guess.
 */
export const chooseTrack = (tracks: ReadonlyArray<CaptionTrack>): CaptionTrack | undefined => {
  const automatic = tracks.find((track) => track.kind === "asr")
  if (automatic === undefined) return tracks[0]
  const language = (track: CaptionTrack) => track.languageCode.split("-")[0]
  return (
    tracks.find((track) => track.kind !== "asr" && language(track) === language(automatic)) ??
    automatic
  )
}

export const parseCues = (timedText: TimedText): ReadonlyArray<Cue> =>
  (timedText.events ?? []).flatMap((event) => {
    const text = (event.segs ?? [])
      .map((segment) => segment.utf8 ?? "")
      .join("")
      .replace(/\s+/g, " ")
      .trim()
    return text === "" ? [] : [{ startSeconds: Math.floor((event.tStartMs ?? 0) / 1000), text }]
  })
