import type { PendingPhoto } from './types'

export interface PhotoDateGroup {
  date: string
  photos: PendingPhoto[]
}

export interface GroupPhotosByTripDateResult {
  groups: PhotoDateGroup[]
  // Had no EXIF timestamp, or its date didn't match any of the given trackDates — there's nowhere
  // to put these until a track for that day exists.
  unmatchedCount: number
}

// "YYYY-MM-DD" in the *local* calendar, matching how track.date is stored/compared everywhere
// else in the app (see renderer/src/formatTrackDate.ts) — never the UTC date, which would misfile
// a photo taken late at night in most US timezones onto the next day.
function localDateString(date: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// Buckets a trip-level photo batch by which existing track's date matches each photo's own EXIF
// timestamp — the matching step behind photos:importForTrip in ipc.ts (trip-level bulk import,
// auto-sorted by day, rather than importing one track at a time). Each returned group still goes
// through the normal single-track import path (dedup, timezone-offset detection) from there — this
// only decides which track a photo's batch belongs to, not whether it's actually importable.
export function groupPhotosByTripDate(
  photos: PendingPhoto[],
  trackDates: string[]
): GroupPhotosByTripDateResult {
  const knownDates = new Set(trackDates)
  const byDate = new Map<string, PendingPhoto[]>()
  let unmatchedCount = 0

  for (const photo of photos) {
    const date = photo.exifTimestamp ? localDateString(new Date(photo.exifTimestamp)) : null
    if (date === null || !knownDates.has(date)) {
      unmatchedCount++
      continue
    }
    const group = byDate.get(date)
    if (group) {
      group.push(photo)
    } else {
      byDate.set(date, [photo])
    }
  }

  return {
    groups: [...byDate.entries()].map(([date, datePhotos]) => ({ date, photos: datePhotos })),
    unmatchedCount
  }
}
