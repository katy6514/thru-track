interface LatLng {
  lat: number
  lng: number
}

// A decorative, not geographically precise, line-art impression of a route — used as the trip
// card's photo-area fallback when a trip has no uploaded photos. Deliberately not a real map
// (no tiles): OpenTopoMap/OpenStreetMap tiles don't send CORS headers, so a canvas snapshot of an
// actual Leaflet map would hit a tainted-canvas error. A plain equirectangular projection (cosine
// longitude correction at the midpoint latitude, no further distortion correction) is plenty
// accurate for a route shape this small on a card.
//
// Each entry in `pointSets` becomes its own `M...L...` path (tracks aren't connected to each
// other, since e.g. a state-grouped trip's days aren't necessarily geographically contiguous) —
// mirroring how the overview map itself draws one polyline per track rather than one connected
// line across the whole trip.
export function buildRouteSketchPaths(
  pointSets: LatLng[][],
  viewBoxSize = 100,
  padding = 10
): string[] {
  const allPoints = pointSets.flat()
  if (allPoints.length === 0) return []

  const lats = allPoints.map((p) => p.lat)
  const lngs = allPoints.map((p) => p.lng)
  const minLat = Math.min(...lats)
  const maxLat = Math.max(...lats)
  const minLng = Math.min(...lngs)
  const maxLng = Math.max(...lngs)

  const latSpan = maxLat - minLat
  const lngSpan = maxLng - minLng
  const midLatRad = ((minLat + maxLat) / 2) * (Math.PI / 180)
  const lngScale = Math.cos(midLatRad)

  const drawable = viewBoxSize - padding * 2
  const projectedLngSpan = lngSpan * lngScale
  // Falls back to a 1 "span" when the route has no extent on an axis (e.g. a single point, or a
  // perfectly north-south line) so scale never divides by zero.
  const largestSpan = Math.max(latSpan, projectedLngSpan) || 1
  const scale = drawable / largestSpan

  const offsetX = padding + (drawable - projectedLngSpan * scale) / 2
  const offsetY = padding + (drawable - latSpan * scale) / 2

  const project = (p: LatLng): string => {
    const x = offsetX + (p.lng - minLng) * lngScale * scale
    // Screen Y increases downward; latitude increases northward, so this flips it.
    const y = offsetY + (maxLat - p.lat) * scale
    return `${x.toFixed(2)},${y.toFixed(2)}`
  }

  return pointSets
    .filter((points) => points.length > 0)
    .map((points) => `M${points.map(project).join('L')}`)
}
