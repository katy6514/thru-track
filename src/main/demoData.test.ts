import { describe, it, expect, beforeEach } from 'vitest'
import Database from 'better-sqlite3'
import { migrate } from './db'
import { Repository } from './repository'
import { generateDemoTrackPoints, buildDemoGpx } from './demoData'

describe('generateDemoTrackPoints', () => {
  it('generates the requested number of points', () => {
    const points = generateDemoTrackPoints(39, -106, new Date('2026-07-01T08:00:00Z'), 6, 36)
    expect(points).toHaveLength(36)
  })

  it('spaces timestamps evenly across the given duration, starting and ending on time', () => {
    const start = new Date('2026-07-01T08:00:00Z')
    const points = generateDemoTrackPoints(39, -106, start, 6, 4)
    expect(points[0].time).toEqual(start)
    expect(points[points.length - 1].time).toEqual(new Date('2026-07-01T14:00:00Z'))
    for (let i = 1; i < points.length; i++) {
      expect(points[i].time.getTime()).toBeGreaterThan(points[i - 1].time.getTime())
    }
  })

  it('climbs then descends rather than monotonically trending in one direction', () => {
    const points = generateDemoTrackPoints(39, -106, new Date('2026-07-01T08:00:00Z'), 6, 11)
    const elevations = points.map((p) => p.ele)
    const maxIndex = elevations.indexOf(Math.max(...elevations))
    // The peak should land somewhere in the middle, not at either end.
    expect(maxIndex).toBeGreaterThan(0)
    expect(maxIndex).toBeLessThan(elevations.length - 1)
    expect(elevations[0]).toBeLessThan(elevations[maxIndex])
    expect(elevations[elevations.length - 1]).toBeLessThan(elevations[maxIndex])
  })

  it('keeps every point within a small bounding box of the base coordinate', () => {
    const points = generateDemoTrackPoints(39, -106, new Date('2026-07-01T08:00:00Z'), 6, 20)
    for (const p of points) {
      expect(p.lat).toBeGreaterThan(38.9)
      expect(p.lat).toBeLessThan(39.2)
      expect(p.lng).toBeGreaterThan(-106.2)
      expect(p.lng).toBeLessThan(-105.9)
    }
  })
})

describe('buildDemoGpx', () => {
  let repo: Repository

  beforeEach(() => {
    const db = new Database(':memory:')
    migrate(db)
    repo = new Repository(db)
  })

  it('produces a GPX string that actually imports as a real, timed track', () => {
    const points = generateDemoTrackPoints(39, -106, new Date('2026-07-01T08:00:00Z'), 6, 12)
    const gpxRaw = buildDemoGpx('Demo Day 1', points)

    const tripId = repo.createTrip('Demo Trip').id
    const [track] = repo.importGpxTrack(tripId, gpxRaw, { filename: 'demo.gpx' })

    expect(track.name).toBe('Demo Day 1')
    expect(track.date).toBe('2026-07-01')

    const storedPoints = repo.getTrackPoints(track.id)
    expect(storedPoints).toHaveLength(12)
    expect(storedPoints[0].timestamp).not.toBeNull()
    expect(storedPoints[0].elevation).not.toBeNull()
  })
})
