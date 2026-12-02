import { useEffect, useState, type FormEvent } from 'react'
import type { Trip } from '../../../shared/types'
import { stateForPoint } from '../../../shared/stateForPoint'
import { cleanErrorMessage } from '../cleanErrorMessage'
import { buildRouteSketchPaths } from '../routeSketch'

interface TripSummary {
  dateRangeLabel: string | null
  states: string[]
  photoDataUri: string | null
  // Only computed when there's no photo (see buildTripSummary) — a line-art impression of the
  // trip's route, drawn from the same sampled points used for `states` above, shown in the card's
  // photo area instead of a flat color block.
  routeSketchPaths: string[] | null
}

function formatTripDate(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })
}

// Shared by refresh (the active trip list) and refreshArchived (the archived one) — both need the
// same trip-list-plus-summaries loading, just from a different endpoint.
async function loadTripsWithSummaries(
  fetchTrips: () => Promise<Trip[]>
): Promise<{ trips: Trip[]; summaries: Map<number, TripSummary> }> {
  const list = await fetchTrips()
  const entries = await Promise.all(
    list.map(async (trip): Promise<[number, TripSummary]> => [
      trip.id,
      await buildTripSummary(trip.id)
    ])
  )
  return { trips: list, summaries: new Map(entries) }
}

// Built from existing per-track endpoints rather than a dedicated backend aggregate — this is a
// local SQLite-backed app and a trip's track count is small enough that a handful of extra IPC
// round trips per trip, done in parallel, is cheap.
async function buildTripSummary(tripId: number): Promise<TripSummary> {
  const tracks = await window.api.tracks.list(tripId)
  if (tracks.length === 0) {
    return { dateRangeLabel: null, states: [], photoDataUri: null, routeSketchPaths: null }
  }

  const sorted = [...tracks].sort((a, b) => a.date.localeCompare(b.date))
  const firstDate = sorted[0].date
  const lastDate = sorted[sorted.length - 1].date
  const dateRangeLabel =
    firstDate === lastDate
      ? formatTripDate(firstDate)
      : `${formatTripDate(firstDate)} – ${formatTripDate(lastDate)}`

  // Sampling just the first/middle/last track (rather than every track, like the full itinerary
  // breakdown on the track list page does) keeps this cheap on a page that loads every trip's
  // summary at once.
  const sampleTracks = [
    ...new Set([sorted[0], sorted[Math.floor(sorted.length / 2)], sorted[sorted.length - 1]])
  ]
  const samplePoints = await Promise.all(sampleTracks.map((t) => window.api.tracks.getPoints(t.id)))
  const states: string[] = []
  for (const points of samplePoints) {
    if (points.length === 0) continue
    const state = stateForPoint(points[0].lat, points[0].lng)
    if (state && !states.includes(state)) states.push(state)
  }

  const photoLists = await Promise.all(sorted.map((t) => window.api.photos.list(t.id)))
  const firstWithPhotos = photoLists.find((photos) => photos.length > 0)
  // The downscaled thumbnail endpoint, not the full-resolution one the gallery/lightbox use — a
  // phone camera original can be several megabytes, which made this card's photo painfully slow
  // (or effectively never) to appear for exactly the trips whose first photo was a big original.
  const photoDataUri = firstWithPhotos
    ? await window.api.photos.getThumbnailDataUri(firstWithPhotos[0].id)
    : null
  // Reuses the same sampled points fetched above for `states` rather than fetching every track's
  // full point list again — an impression of the route's shape, not a precise map, so sampling a
  // few tracks is plenty and keeps this page's cost the same as before this feature existed.
  const routeSketchPaths = photoDataUri ? null : buildRouteSketchPaths(samplePoints)

  return { dateRangeLabel, states, photoDataUri, routeSketchPaths }
}

interface TripListProps {
  onSelectTrip: (trip: Trip) => void
  onShowHowTo: () => void
}

function TripList({ onSelectTrip, onShowHowTo }: TripListProps): React.JSX.Element {
  const [trips, setTrips] = useState<Trip[]>([])
  const [summaries, setSummaries] = useState<Map<number, TripSummary>>(new Map())
  const [archivedTrips, setArchivedTrips] = useState<Trip[]>([])
  const [archivedSummaries, setArchivedSummaries] = useState<Map<number, TripSummary>>(new Map())
  // The archived list is loaded lazily (only once the hiker actually asks to see it, in
  // toggleArchivedView below) rather than alongside the active list on every mount — most
  // sessions never open it, and building a summary for every archived trip is exactly as costly
  // as doing it for every active one.
  const [viewingArchived, setViewingArchived] = useState(false)
  const [newTripName, setNewTripName] = useState('')
  const [renamingId, setRenamingId] = useState<number | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [error, setError] = useState('')
  // Rename/Archive/Delete stay hidden until the hiker explicitly asks to edit the list — keeps a
  // plain trip row down to just its name and date the rest of the time, rather than three buttons
  // on every row all the time.
  const [editing, setEditing] = useState(false)

  const refresh = async (): Promise<void> => {
    const { trips: list, summaries: map } = await loadTripsWithSummaries(window.api.trips.list)
    setTrips(list)
    setSummaries(map)
  }

  const refreshArchived = async (): Promise<void> => {
    const { trips: list, summaries: map } = await loadTripsWithSummaries(
      window.api.trips.listArchived
    )
    setArchivedTrips(list)
    setArchivedSummaries(map)
  }

  useEffect(() => {
    refresh()
  }, [])

  const toggleArchivedView = async (): Promise<void> => {
    const next = !viewingArchived
    setEditing(false)
    setRenamingId(null)
    setViewingArchived(next)
    if (next) await refreshArchived()
  }

  const handleCreate = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    setError('')
    try {
      await window.api.trips.create(newTripName)
      setNewTripName('')
      await refresh()
    } catch (err) {
      setError(cleanErrorMessage(err))
    }
  }

  const [creatingDemo, setCreatingDemo] = useState(false)

  // Jumps straight into the new demo trip (rather than just refreshing the list) — the whole
  // point is a one-click way to see every feature already populated, so landing back on an empty
  // trip list after "loading" one would undercut that.
  const handleCreateDemo = async (): Promise<void> => {
    setError('')
    setCreatingDemo(true)
    try {
      const trip = await window.api.trips.createDemo()
      onSelectTrip(trip)
    } catch (err) {
      setError(cleanErrorMessage(err))
    } finally {
      setCreatingDemo(false)
    }
  }

  const toggleEditing = (): void => {
    // Leaving edit mode with a rename form still open would strand it visible with no way to
    // reach it again except re-entering edit mode — just cancel it, nothing was saved anyway.
    setRenamingId(null)
    setEditing((v) => !v)
  }

  const startRename = (trip: Trip): void => {
    setRenamingId(trip.id)
    setRenameValue(trip.name)
  }

  const submitRename = async (e: FormEvent, id: number): Promise<void> => {
    e.preventDefault()
    setError('')
    try {
      await window.api.trips.rename(id, renameValue)
      setRenamingId(null)
      await (viewingArchived ? refreshArchived() : refresh())
    } catch (err) {
      setError(cleanErrorMessage(err))
    }
  }

  const handleArchive = async (trip: Trip): Promise<void> => {
    setError('')
    try {
      await window.api.trips.archive(trip.id)
      await refresh()
    } catch (err) {
      setError(cleanErrorMessage(err))
    }
  }

  const handleUnarchive = async (trip: Trip): Promise<void> => {
    setError('')
    try {
      await window.api.trips.unarchive(trip.id)
      await refreshArchived()
      await refresh()
    } catch (err) {
      setError(cleanErrorMessage(err))
    }
  }

  const handleDelete = async (trip: Trip): Promise<void> => {
    if (
      !window.confirm(
        `Delete "${trip.name}"? This deletes every day in this trip and everything in them ` +
          `(photos, messages, journal entries). This cannot be undone.`
      )
    )
      return
    setError('')
    try {
      await window.api.trips.delete(trip.id)
      await (viewingArchived ? refreshArchived() : refresh())
    } catch (err) {
      setError(cleanErrorMessage(err))
    }
  }

  // Shared by the active and archived lists below — identical row shape (rename form, trip
  // card with its summary, then whatever action buttons fit that list) with only the actions
  // actually differing between them.
  const renderTripRow = (
    trip: Trip,
    summary: TripSummary | undefined,
    actions: React.ReactNode
  ): React.JSX.Element => (
    <li key={trip.id} className="trip-row">
      {renamingId === trip.id ? (
        <form className="rename-form" onSubmit={(e) => submitRename(e, trip.id)}>
          <input
            type="text"
            value={renameValue}
            autoFocus
            onChange={(e) => setRenameValue(e.target.value)}
          />
          <button type="submit">Save</button>
          <button type="button" onClick={() => setRenamingId(null)}>
            Cancel
          </button>
        </form>
      ) : (
        <>
          <button type="button" className="trip-name" onClick={() => onSelectTrip(trip)}>
            <div
              className="trip-name-photo"
              style={
                summary?.photoDataUri
                  ? ({ '--trip-photo': `url(${summary.photoDataUri})` } as React.CSSProperties)
                  : undefined
              }
            >
              {!summary?.photoDataUri &&
                summary?.routeSketchPaths &&
                summary.routeSketchPaths.length > 0 && (
                  <svg
                    className="trip-name-sketch"
                    viewBox="0 0 100 100"
                    preserveAspectRatio="xMidYMid meet"
                    aria-hidden="true"
                  >
                    {summary.routeSketchPaths.map((d, i) => (
                      <path key={i} d={d} />
                    ))}
                  </svg>
                )}
            </div>
            <div className="trip-name-content">
              <span className="trip-name-text">{trip.name}</span>
              {summary?.dateRangeLabel && (
                <span className="trip-date-range">{summary.dateRangeLabel}</span>
              )}
              {summary && summary.states.length > 0 && (
                <span className="trip-states">{summary.states.join(', ')}</span>
              )}
            </div>
          </button>
          {actions}
        </>
      )}
    </li>
  )

  return (
    <div className="trip-list">
      <div className="trip-list-header">
        <h1>{viewingArchived ? 'Archived Trips' : 'Trips'}</h1>
        <div className="trip-list-header-actions">
          <button type="button" className="how-to-link" onClick={toggleArchivedView}>
            {viewingArchived ? 'Back to trips' : 'View archived trips'}
          </button>
          {!viewingArchived && (
            <button type="button" className="how-to-link" onClick={onShowHowTo}>
              How to use this app
            </button>
          )}
          {!viewingArchived && (
            <button
              type="button"
              className="how-to-link"
              onClick={handleCreateDemo}
              disabled={creatingDemo}
            >
              {creatingDemo ? 'Loading demo…' : 'Load demo trip'}
            </button>
          )}
        </div>
      </div>

      {!viewingArchived && (
        <form className="new-trip-form" onSubmit={handleCreate}>
          <input
            type="text"
            placeholder="New trip name (e.g. PCT 2026)"
            value={newTripName}
            onChange={(e) => setNewTripName(e.target.value)}
          />
          <button type="submit">Create trip</button>
        </form>
      )}

      {error && <p className="error">{error}</p>}

      {viewingArchived ? (
        archivedTrips.length === 0 ? (
          <p className="empty">No archived trips.</p>
        ) : (
          <ul className="trips">
            {archivedTrips.map((trip) =>
              renderTripRow(
                trip,
                archivedSummaries.get(trip.id),
                <div className="trip-actions">
                  <button type="button" onClick={() => handleUnarchive(trip)}>
                    Unarchive
                  </button>
                  <button type="button" onClick={() => startRename(trip)}>
                    Rename
                  </button>
                  <button type="button" onClick={() => handleDelete(trip)}>
                    Delete
                  </button>
                </div>
              )
            )}
          </ul>
        )
      ) : trips.length === 0 ? (
        <p className="empty">
          No trips yet. Create one above to get started, or{' '}
          <button type="button" className="how-to-link" onClick={handleCreateDemo}>
            load a demo trip
          </button>{' '}
          to see how it works first.
        </p>
      ) : (
        <>
          <div className="list-edit-toggle">
            <button type="button" onClick={toggleEditing}>
              {editing ? 'Done' : 'Edit trips'}
            </button>
          </div>
          <ul className="trips">
            {trips.map((trip) =>
              renderTripRow(
                trip,
                summaries.get(trip.id),
                editing && (
                  <div className="trip-actions">
                    <button type="button" onClick={() => startRename(trip)}>
                      Rename
                    </button>
                    <button type="button" onClick={() => handleArchive(trip)}>
                      Archive
                    </button>
                    <button type="button" onClick={() => handleDelete(trip)}>
                      Delete
                    </button>
                  </div>
                )
              )
            )}
          </ul>
        </>
      )}
    </div>
  )
}

export default TripList
