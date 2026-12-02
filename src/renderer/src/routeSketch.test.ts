import { describe, expect, it } from 'vitest'
import { buildRouteSketchPaths } from './routeSketch'

describe('buildRouteSketchPaths', () => {
  it('returns nothing for no points', () => {
    expect(buildRouteSketchPaths([])).toEqual([])
    expect(buildRouteSketchPaths([[]])).toEqual([])
  })

  it('returns one path per non-empty point set, skipping empty ones', () => {
    const paths = buildRouteSketchPaths([
      [
        { lat: 47.5, lng: -113.5 },
        { lat: 47.6, lng: -113.4 }
      ],
      [],
      [
        { lat: 47.7, lng: -113.3 },
        { lat: 47.8, lng: -113.2 }
      ]
    ])
    expect(paths).toHaveLength(2)
    for (const path of paths) {
      expect(path).toMatch(/^M[\d.]+,[\d.]+L[\d.]+,[\d.]+$/)
    }
  })

  it('keeps every projected coordinate within the padded viewBox', () => {
    const paths = buildRouteSketchPaths(
      [
        [
          { lat: 47.5, lng: -113.9 },
          { lat: 48.1, lng: -113.5 },
          { lat: 47.2, lng: -112.8 }
        ]
      ],
      100,
      10
    )
    const coords = paths[0]
      .slice(1)
      .split('L')
      .map((pair) => pair.split(',').map(Number))
    for (const [x, y] of coords) {
      expect(x).toBeGreaterThanOrEqual(10)
      expect(x).toBeLessThanOrEqual(90)
      expect(y).toBeGreaterThanOrEqual(10)
      expect(y).toBeLessThanOrEqual(90)
    }
  })

  it('does not divide by zero when every point is identical', () => {
    const paths = buildRouteSketchPaths([
      [
        { lat: 47.5, lng: -113.5 },
        { lat: 47.5, lng: -113.5 }
      ]
    ])
    expect(paths).toHaveLength(1)
    expect(paths[0]).not.toMatch(/NaN|Infinity/)
  })
})
