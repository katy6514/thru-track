import { writeFile, mkdtemp } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import type { Repository } from './repository'
import { storePhotoFile, hashPhotoContent } from './fileStorageManager'
import type { Trip } from '../shared/types'

// Two tiny synthetic JPEGs (same ones used as test fixtures — see src/main/__fixtures__) embedded
// directly as base64 rather than shipped as packaged resources, so there's no packaged-vs-dev
// resource-path resolution to get right. Their own baked-in EXIF is irrelevant here — createPhoto
// below is given explicit timestamp/lat/lng matching the demo track, not whatever's in the file.
const DEMO_PHOTO_1_BASE64 =
  '/9j/4AAQSkZJRgABAQAAAQABAAD/4QCyRXhpZgAATU0AKgAAAAgAAodpAAQAAAABAAAAJoglAAQAAAABAAAASAAAAAAAAZADAAIAAAAUAAAANDIwMjY6MDc6MDEgMTQ6MDU6MzAAAAQAAQACAAAAAk4AAAAAAgAFAAAAAwAAAHoAAwACAAAAAlcAAAAABAAFAAAAAwAAAJIAAAAuAAAAAQAAADMAAAABAAADPAAAAGQAAAB5AAAAAQAAAC0AAAABAAAOfAAAAGT/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAeACgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwC7RRRXunihRRRQAUUUUAFFFFABRRRQAUUUUAf/2Q=='
const DEMO_PHOTO_2_BASE64 =
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAeACgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwCOiiivmj7AKKKKACiiigAooooAKKKKACiiigD/2Q=='

const DAY_1_JOURNAL =
  'Demo entry — not a real hike. Started early from the trailhead, cool morning air and not a ' +
  'soul around for the first few miles. The climb up to the ridge took longer than I’d ' +
  'planned for, but the view at the top made up for it: clear skies in every direction, and I ' +
  'could just make out tomorrow’s pass in the distance. Camped a little short of where I ' +
  'meant to, legs were done. Good day.'

const DAY_2_JOURNAL =
  'Demo entry — not a real hike. Woke up to frost on the tent, first cold one of the trip. The ' +
  'pass was windier than expected but nothing dangerous — just had to put the jacket on for the ' +
  'first time in a week. Got a message out from the saddle once I had a clear view of the sky. ' +
  'Long downhill into the valley after that, knees are feeling it tonight.'

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function daysAgoAt(daysAgo: number, hour: number): Date {
  const date = new Date()
  date.setDate(date.getDate() - daysAgo)
  date.setHours(hour, 0, 0, 0)
  return date
}

export interface DemoPoint {
  lat: number
  lng: number
  ele: number
  time: Date
}

// A gentle winding climb-then-descend shape — enough to produce a believable distance and
// elevation gain in the stats, not a real trail's actual path. Exported for direct testing (see
// demoData.test.ts) — createDemoTrip itself can't be unit tested under plain Node/vitest since
// attachDemoPhoto below reaches into Electron's app.getPath via storePhotoFile, same boundary as
// every other Electron-API-dependent piece of the main process.
export function generateDemoTrackPoints(
  baseLat: number,
  baseLng: number,
  startTime: Date,
  hours: number,
  pointCount: number
): DemoPoint[] {
  const points: DemoPoint[] = []
  for (let i = 0; i < pointCount; i++) {
    const t = i / (pointCount - 1)
    const lat = baseLat + t * 0.08 + Math.sin(t * Math.PI * 4) * 0.004
    const lng = baseLng + t * 0.05 + Math.cos(t * Math.PI * 3) * 0.004
    const ele = Math.round(2800 + Math.sin(t * Math.PI) * 350)
    const time = new Date(startTime.getTime() + t * hours * 60 * 60 * 1000)
    points.push({ lat, lng, ele, time })
  }
  return points
}

export function buildDemoGpx(trackName: string, points: DemoPoint[]): string {
  const trkpts = points
    .map(
      (p) =>
        `<trkpt lat="${p.lat.toFixed(6)}" lon="${p.lng.toFixed(6)}">` +
        `<ele>${p.ele}</ele><time>${p.time.toISOString()}</time></trkpt>`
    )
    .join('')
  return `<?xml version="1.0"?><gpx><trk><name>${trackName}</name><trkseg>${trkpts}</trkseg></trk></gpx>`
}

async function writeTempPhoto(base64: string, filename: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'thru-track-demo-'))
  const filePath = join(dir, filename)
  await writeFile(filePath, Buffer.from(base64, 'base64'))
  return filePath
}

async function attachDemoPhoto(
  repository: Repository,
  trackId: number,
  base64: string,
  filename: string,
  point: DemoPoint
): Promise<void> {
  const tempPath = await writeTempPhoto(base64, filename)
  const buffer = Buffer.from(base64, 'base64')
  const storedPath = await storePhotoFile(tempPath, trackId)
  repository.createPhoto(
    trackId,
    storedPath,
    point.time.toISOString(),
    point.lat,
    point.lng,
    hashPhotoContent(buffer)
  )
}

// Seeds one fully-populated fictional trip — a track, journal entry, and photo for each of two
// days, plus a satellite message on day two — so a first-time visitor (or a portfolio viewer) can
// see every major feature populated without having to find a real GPX file and photos first.
// Clearly labeled as a demo throughout (trip/track names, journal text) so it's never mistaken
// for a real import.
export async function createDemoTrip(repository: Repository): Promise<Trip> {
  const trip = repository.createTrip('Demo Trip (sample data)')

  const day1Points = generateDemoTrackPoints(39.1, -106.6, daysAgoAt(1, 8), 6, 36)
  const [day1Track] = repository.importGpxTrack(trip.id, buildDemoGpx('Demo Day 1', day1Points), {
    filename: `demo-day-1-${pad(1)}.gpx`
  })
  repository.saveEntry(day1Track.id, DAY_1_JOURNAL)
  await attachDemoPhoto(
    repository,
    day1Track.id,
    DEMO_PHOTO_1_BASE64,
    'demo-photo-1.jpg',
    day1Points[10]
  )

  const day2Points = generateDemoTrackPoints(39.18, -106.55, daysAgoAt(0, 8), 7, 40)
  const [day2Track] = repository.importGpxTrack(trip.id, buildDemoGpx('Demo Day 2', day2Points), {
    filename: `demo-day-2-${pad(2)}.gpx`
  })
  repository.saveEntry(day2Track.id, DAY_2_JOURNAL)
  await attachDemoPhoto(
    repository,
    day2Track.id,
    DEMO_PHOTO_2_BASE64,
    'demo-photo-2.jpg',
    day2Points[20]
  )

  // toISOString() (not toUTCString()) deliberately — its trailing "Z" is what tells
  // parseTimestampAsUtcMs to trust this as an already-UTC instant rather than reinterpreting it
  // through the importing machine's own local timezone (see that function's own doc comment).
  const messagePoint = day2Points[30]
  const messageCsv = [
    'Time UTC,Latitude,Longitude,Text',
    `"${messagePoint.time.toISOString()}",${messagePoint.lat},${messagePoint.lng},"Made camp at the saddle, feeling strong!"`
  ].join('\n')
  repository.importInreachMessages(day2Track.id, messageCsv)

  return trip
}
