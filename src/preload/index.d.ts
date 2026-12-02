import { ElectronAPI } from '@electron-toolkit/preload'
import type {
  Trip,
  Track,
  TrackPoint,
  Entry,
  GpxImportNeedsDate,
  GpxImportNeedsStartDate,
  GpxBatchImportResult,
  Photo,
  PendingPhoto,
  PhotoImportNeedsOffset,
  PhotoImportResult,
  TripPhotoImportResult,
  Message
} from '../shared/types'

interface Api {
  pingDb: () => Promise<{ dbPath: string; sqliteVersion: string }>
  trips: {
    create: (name: string) => Promise<Trip>
    createDemo: () => Promise<Trip>
    list: () => Promise<Trip[]>
    listArchived: () => Promise<Trip[]>
    rename: (id: number, name: string) => Promise<Trip>
    archive: (id: number) => Promise<Trip>
    unarchive: (id: number) => Promise<Trip>
    delete: (id: number) => Promise<void>
  }
  tracks: {
    list: (tripId: number) => Promise<Track[]>
    importGpx: (
      tripId: number
    ) => Promise<
      Track[] | GpxImportNeedsDate | GpxImportNeedsStartDate | GpxBatchImportResult | null
    >
    importGpxWithDate: (tripId: number, gpxRaw: string, date: string) => Promise<Track[]>
    importGpxWithStartDate: (tripId: number, gpxRaw: string, startDate: string) => Promise<Track[]>
    getPoints: (trackId: number) => Promise<TrackPoint[]>
    update: (
      id: number,
      updates: { name?: string; startLocation?: string; endLocation?: string }
    ) => Promise<Track>
    delete: (trackId: number) => Promise<void>
  }
  entries: {
    get: (trackId: number) => Promise<Entry | null>
    save: (trackId: number, text: string) => Promise<Entry>
  }
  photos: {
    list: (trackId: number) => Promise<Photo[]>
    import: (trackId: number) => Promise<PhotoImportResult | PhotoImportNeedsOffset>
    importForTrip: (tripId: number) => Promise<TripPhotoImportResult | null>
    importWithOffset: (
      trackId: number,
      pending: PendingPhoto[],
      offsetMinutes: number
    ) => Promise<PhotoImportResult>
    getDataUri: (photoId: number) => Promise<string>
    getThumbnailDataUri: (photoId: number) => Promise<string>
    updateCaption: (photoId: number, caption: string) => Promise<Photo>
  }
  messages: {
    importCsv: (trackId: number) => Promise<Message[] | null>
    list: (trackId: number) => Promise<Message[]>
  }
  photoUpload: {
    start: (trackId: number) => Promise<{ url: string; qrDataUri: string }>
    startForTrip: (tripId: number) => Promise<{ url: string; qrDataUri: string }>
    stop: () => Promise<void>
    onBatchReceived: (
      callback: (result: PhotoImportResult | PhotoImportNeedsOffset) => void
    ) => () => void
    onBatchError: (callback: (message: string) => void) => () => void
    onTripBatchReceived: (callback: (result: TripPhotoImportResult) => void) => () => void
    onTripBatchError: (callback: (message: string) => void) => () => void
  }
  gpxUpload: {
    start: (tripId: number) => Promise<{ url: string; qrDataUri: string }>
    stop: () => Promise<void>
    onReceived: (
      callback: (result: Track[] | GpxImportNeedsDate | GpxImportNeedsStartDate) => void
    ) => () => void
    onError: (callback: (message: string) => void) => () => void
  }
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: Api
  }
}
