import { describe, it, expect } from 'vitest'
import { groupPhotosByTripDate } from './groupPhotosByTripDate'
import type { PendingPhoto } from './types'

let nextHash = 0
function photo(localDateTime: Date, overrides: Partial<PendingPhoto> = {}): PendingPhoto {
  nextHash++
  return {
    filePath: `/fake/photo-${nextHash}.jpg`,
    exifTimestamp: localDateTime.toISOString(),
    exifLat: null,
    exifLng: null,
    contentHash: `hash-${nextHash}`,
    ...overrides
  }
}

describe('groupPhotosByTripDate', () => {
  it('groups photos by matching local date to a track date', () => {
    const julyFirstMorning = photo(new Date(2026, 6, 1, 8, 0))
    const julyFirstEvening = photo(new Date(2026, 6, 1, 20, 0))
    const julySecond = photo(new Date(2026, 6, 2, 9, 0))

    const result = groupPhotosByTripDate(
      [julyFirstMorning, julyFirstEvening, julySecond],
      ['2026-07-01', '2026-07-02']
    )

    expect(result.unmatchedCount).toBe(0)
    expect(result.groups).toHaveLength(2)
    expect(result.groups.find((g) => g.date === '2026-07-01')?.photos).toEqual([
      julyFirstMorning,
      julyFirstEvening
    ])
    expect(result.groups.find((g) => g.date === '2026-07-02')?.photos).toEqual([julySecond])
  })

  it('keeps a late-night photo on its own local day rather than the UTC date', () => {
    // 11:30pm local — bucketing via the UTC date instead would land this on the wrong day in
    // any timezone west of UTC.
    const lateNight = photo(new Date(2026, 6, 1, 23, 30))
    const result = groupPhotosByTripDate([lateNight], ['2026-07-01'])
    expect(result.unmatchedCount).toBe(0)
    expect(result.groups).toEqual([{ date: '2026-07-01', photos: [lateNight] }])
  })

  it('counts a photo with no EXIF timestamp as unmatched', () => {
    const noTimestamp = photo(new Date(2026, 6, 1, 8, 0), { exifTimestamp: null })
    const result = groupPhotosByTripDate([noTimestamp], ['2026-07-01'])
    expect(result.groups).toEqual([])
    expect(result.unmatchedCount).toBe(1)
  })

  it('counts a photo whose date matches no track as unmatched', () => {
    const wrongDay = photo(new Date(2026, 6, 15, 8, 0))
    const result = groupPhotosByTripDate([wrongDay], ['2026-07-01', '2026-07-02'])
    expect(result.groups).toEqual([])
    expect(result.unmatchedCount).toBe(1)
  })

  it('returns no groups and no unmatched for an empty batch', () => {
    expect(groupPhotosByTripDate([], ['2026-07-01'])).toEqual({ groups: [], unmatchedCount: 0 })
  })

  it('mixes matched and unmatched photos in the same batch', () => {
    const matched = photo(new Date(2026, 6, 1, 8, 0))
    const unmatchedNoDate = photo(new Date(2026, 6, 1, 8, 0), { exifTimestamp: null })
    const unmatchedWrongDay = photo(new Date(2026, 6, 20, 8, 0))

    const result = groupPhotosByTripDate(
      [matched, unmatchedNoDate, unmatchedWrongDay],
      ['2026-07-01']
    )

    expect(result.groups).toEqual([{ date: '2026-07-01', photos: [matched] }])
    expect(result.unmatchedCount).toBe(2)
  })
})
