export interface Trip {
  id: number
  name: string
  createdAt: string
  updatedAt: string
  // Null for an active trip; set to when it was archived otherwise. An archived trip is excluded
  // from the main trip list (see Repository.listTrips) but not deleted — everything under it is
  // untouched and it can be unarchived back into the main list at any time.
  archivedAt: string | null
}

export interface Track {
  id: number
  tripId: number
  name: string
  date: string
  // Hiker-authored, free text, independent of whether the track is timed — e.g. "Canadian Border"
  // / "Lake Elizabeth" for a point-to-point day. Both null until added; neither is inferred from
  // GPS data the way name/date can be for an untimed track.
  startLocation: string | null
  endLocation: string | null
  createdAt: string
}

export interface TrackPoint {
  lat: number
  lng: number
  elevation: number | null
  // Null for a "timeless" track (e.g. a route retraced after the fact in CalTopo rather than
  // recorded live) — GPS timestamps are absent, but point order (the traced path) is preserved.
  timestamp: string | null
}

// Returned by a GPX import attempt when the track has no timestamps and no date could be
// inferred from the filename — the caller must re-submit the import with an explicit date.
export interface GpxImportNeedsDate {
  needsDate: true
  gpxRaw: string
}

// Returned when the GPX file holds several <trk> segments (e.g. a whole trail's worth of legs
// exported from CalTopo as one file) and more than one of them has no timestamp of its own — the
// caller must re-submit with a single start date, which the untimed segments are then dated from
// sequentially, one calendar day apart. segmentCount is the number of segments (not just the
// untimed ones) so the prompt can tell the hiker how many tracks this file is about to become.
export interface GpxImportNeedsStartDate {
  needsStartDate: true
  gpxRaw: string
  segmentCount: number
}

// Returned by tracks:importGpx when more than one file was selected at once (multi-select file
// picker). Every file that imported cleanly lands in importedTracks; a file that would otherwise
// need a date/start-date prompt is deliberately NOT prompted for here — a multi-file sequential
// prompt wizard isn't worth building for what should be the rare case (most GPX exports carry
// real timestamps or a date-bearing filename) — it's named in needsAttention instead, left for
// the hiker to import individually via the single-file flow, which already prompts for a date.
export interface GpxBatchImportResult {
  batchImport: true
  importedTracks: Track[]
  needsAttention: { filename: string }[]
}

// One plain-text journal entry per track (v1 is plain text only, no markdown/rich text).
export interface Entry {
  id: number
  trackId: number
  text: string
  updatedAt: string
}

// A photo imported into a track (issue #9). `filepath` points at the app-managed copy under
// userData (see the main-process File Storage Manager) — never the hiker's original file
// location, which may move or be deleted after import. `timestamp` comes from the photo's own
// EXIF DateTimeOriginal and is assumed to already line up with the track's clock (timezone
// correction is a separate slice, issue #10). `lat`/`lng` come from the photo's own EXIF GPS
// when present, otherwise from the Position Interpolator against the track's points — and are
// both null when neither source can place the photo (no EXIF GPS AND the track is timeless, so
// there's no time axis to interpolate against either). A null-position photo still appears in a
// track's photo list, it's just not shown as a map pin. `caption` is hiker-authored, free text,
// null until they add one — entirely independent of the photo's own EXIF data.
export interface Photo {
  id: number
  trackId: number
  filepath: string
  timestamp: string | null
  lat: number | null
  lng: number | null
  caption: string | null
  createdAt: string
}

// A single photo's extracted EXIF data, captured up front by a `photos:import` call but not yet
// copied into managed storage or written to the DB — see PhotoImportNeedsOffset below. `filePath`
// is still the hiker's original file location at this point (the managed copy is only made once
// `photos:importWithOffset` finalizes the batch).
export interface PendingPhoto {
  filePath: string
  exifTimestamp: string | null
  exifLat: number | null
  exifLng: number | null
  contentHash: string
}

// Returned by `photos:import` instead of `Photo[]` when the track is timed AND at least one photo
// in the selected batch has its own EXIF timestamp — i.e. there's an actual track clock to compare
// against (see the Timezone Offset Detector, issue #10). The renderer must show a confirm/adjust
// prompt for `proposedOffsetMinutes` and resubmit via `photos:importWithOffset` to actually store
// the batch. When the track is timeless, or no photo in the batch has any EXIF timestamp at all,
// `photos:import` skips this step entirely and imports directly (there's nothing to compare).
export interface PhotoImportNeedsOffset {
  needsOffsetConfirm: true
  proposedOffsetMinutes: number
  pending: PendingPhoto[]
  duplicatesSkipped: number
  // Set when `proposedOffsetMinutes` is implausible for a real camera-clock error (see
  // PLAUSIBLE_DRIFT_MINUTES) AND some other track in the same trip would need only a plausible
  // one for this same batch — a strong signal these photos were meant for that day instead of
  // this one, not that this camera's clock is unusually wrong. Null whenever there's no such
  // better-fitting track (including the common case where this track's own offset is already
  // plausible, so nothing else was even checked).
  suggestedTrack: { trackId: number; name: string; date: string; offsetMinutes: number } | null
}

// A completed import (offset-confirm not needed, or already resolved via
// `photos:importWithOffset`). `duplicatesSkipped` counts files that matched an existing photo's
// content hash for this track and were silently not re-imported — surfaced to the hiker as a
// small notice rather than left invisible, so "I picked 5 photos but only see 3 new ones" has an
// answer.
export interface PhotoImportResult {
  photos: Photo[]
  duplicatesSkipped: number
}

// Returned by `photos:importForTrip` — a whole-trip batch, auto-sorted into whichever existing
// track matches each photo's own date (by EXIF timestamp), rather than the hiker having to import
// day by day. Deliberately simpler than the per-track path: a day whose photos need a clock-offset
// correction isn't auto-imported here at all (see `needsAttention`) — a multi-day batch offset
// wizard isn't worth building for what should be the rare case, so that day is just left for the
// hiker to re-import normally via that track's own Import Photos, which already handles it.
export interface TripPhotoImportResult {
  importedCount: number
  duplicatesSkipped: number
  needsAttention: { trackId: number; trackName: string; date: string; photoCount: number }[]
  // Had no EXIF timestamp, or its date didn't match any track in this trip — not imported
  // anywhere; the hiker can still import these manually once the right day's track exists.
  unmatchedCount: number
}

// A satellite check-in message imported from a device export (issue #11). timestamp/lat/lng are
// never null: a satellite messenger transmits its own GPS position with every message, so a
// message is never dependent on the track's own timestamps/interpolation the way a photo would
// be. `source` is a literal union so future sources (e.g. 'spot') type-check cleanly when added —
// for now only 'inreach' is ever written.
export interface Message {
  id: number
  trackId: number
  content: string
  timestamp: string
  lat: number
  lng: number
  source: 'inreach'
  createdAt: string
}
