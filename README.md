# Thru Track

![CI](https://github.com/katy6514/thru-track/actions/workflows/ci.yml/badge.svg)
![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)

A local-first desktop app for hikers to reconstruct and write up a trail day from GPS tracks, photos, and satellite messages — then print it for the people who weren't there. No cloud account, no subscription: your data lives in one SQLite file on your own machine. See [`trail-journal-project-context.md`](./trail-journal-project-context.md) for the full design rationale.

## Screenshots

<!--
  Replace these placeholders with real screenshots, saved at the paths the table below points to:
    docs/screenshots/trip-list.png      — the trip list page, ideally with the demo trip visible
    docs/screenshots/track-detail.png   — a track detail page with the map, timeline, and journal all visible
    docs/screenshots/photo-lightbox.png — a photo open in the full-screen lightbox
-->

| Trip list                                    | Track detail                                       | Photo lightbox                                         |
| -------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------ |
| ![Trip list](docs/screenshots/trip-list.png) | ![Track detail](docs/screenshots/track-detail.png) | ![Photo lightbox](docs/screenshots/photo-lightbox.png) |

## Try it without your own data

Launch the app and click **Load demo trip** on the trip list (or in the empty state) — it seeds a fictional two-day trip with tracks, journal entries, photos, and a satellite message, so every feature below is populated immediately.

## Features

- **Reconstruct a day from everything you captured.** Import a GPS track (GPX), photos, and satellite check-ins (Garmin inReach CSV) for a day, and scrub through a synchronized map + timeline to see where you were when each photo or message happened.
- **Photo-to-GPS matching without EXIF GPS.** A photo with no embedded GPS still gets placed on the map, interpolated from the track's own timestamped points.
- **Automatic clock-drift correction.** Detects when a camera's clock doesn't match the GPS track's clock (wrong timezone, DST never adjusted) and offers to correct the whole batch — or suggests a different day entirely if the photos look like they actually belong there.
- **Bulk, trip-level import.** Import a whole camera roll or a folder of GPX files at once; each file is auto-sorted onto whichever day it matches.
- **Phone → desktop transfer with no cloud and no companion app.** Scan a QR code to send photos or a GPX file from your phone straight to the desktop app over your own wifi — a short-lived local server, nothing leaves your network.
- **Write the story, then print it.** A distraction-free journal editor per day, with a one-click print/PDF export formatted for reading on paper.
- **Archive, don't delete.** Finished trips can be tucked out of the main list without losing anything.

## Tech notes

Electron + React + TypeScript, SQLite via `better-sqlite3` (hand-written migrations, no ORM). A few things worth a closer look if you're reading this as code, not just running it:

- `src/shared/timezoneOffsetDetector.ts` / `src/shared/positionInterpolator.ts` — the clock-drift and photo-placement heuristics described above.
- `src/main/photoUploadServer.ts` — a from-scratch local HTTP server + QR code for the phone-upload flow, including picking the right LAN interface (filtering out VPN tunnels and carrier-grade NAT addresses).
- `src/shared/groupTracksByState.ts` — clusters a trip's days by which US state they're in, with border-crossing detection so a day that briefly straddles a state line doesn't fragment the itinerary.
- 220+ tests (`npm test`), with pure logic (date matching, offset detection, state grouping) kept in `src/shared/` specifically so it's testable without an Electron or DOM environment.

## Recommended IDE Setup

- [VSCode](https://code.visualstudio.com/) + [ESLint](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint) + [Prettier](https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode)

## Project Setup

### Install

```bash
$ npm install
```

### Development

```bash
$ npm run dev
```

### Build

```bash
# For windows
$ npm run build:win

# For macOS
$ npm run build:mac

# For Linux
$ npm run build:linux
```

Builds are unsigned (no paid Apple/Microsoft developer certificate) — macOS Gatekeeper and Windows SmartScreen will warn on first launch. On macOS, right-click the app and choose **Open** to bypass this.

## Notes on Local Development

A few non-obvious gotchas encountered while working on this app — worth checking here before re-debugging them from scratch.

### Rebuilding `better-sqlite3` — use the Electron-targeted rebuild, not plain `npm rebuild`

`better-sqlite3` is a native module compiled against a specific Node ABI version. The app runs inside **Electron's** bundled Node, which is a different ABI than your system's `node` — so two different builds of the module are needed for two different purposes:

- **To run `vitest`** (plain Node, via the CLI): `npm rebuild better-sqlite3` targets your system Node. Use this if tests are failing with a `NODE_MODULE_VERSION` mismatch error.
- **To run the app** (`npm run dev`, or a packaged build): `npx electron-rebuild -f -w better-sqlite3` targets Electron's own Node version.

These two builds are **not interchangeable** — running `npm rebuild` to fix a failing test suite will silently break the Electron app's SQLite access the next time you launch it (and vice versa).

**Important: use `npx electron-rebuild -f -w better-sqlite3` (with `-f`/`--force`), not `npx electron-builder install-app-deps`, to switch back.** `install-app-deps` calls the same underlying `@electron/rebuild` tool, but that tool skips its own rebuild step if a stamp file it wrote last time (`node_modules/better-sqlite3/build/Release/.forge-meta`) already claims the right target — _without_ checking whether the actual compiled binary still matches. If you've run a plain `npm rebuild` in between (which has no idea that stamp file exists, so never updates it), that stamp goes stale: `install-app-deps` reads it, believes nothing needs to change, and reports success while leaving the wrong binary in place. The `-f` flag skips that stamp check and always genuinely rebuilds.

To check which one is currently in place without launching the full app, load the module inside Electron's own runtime directly:

```bash
ELECTRON_RUN_AS_NODE=1 ./node_modules/.bin/electron -e "require('better-sqlite3')(':memory:'); console.log('OK')"
```

### Testing a packaged build locally on macOS

For anything that needs a real packaged app rather than `npm run dev` — see "Local Network permission" below — the fastest path is an unpacked build (skips DMG creation):

```bash
npm run build:unpack
```

This produces `dist/mac/Thru Track.app`. Without a paid Apple Developer ID, `electron-builder` skips code signing entirely, and Electron's JIT won't run a fully unsigned app on modern macOS — ad-hoc sign it before launching:

```bash
codesign --force --deep --sign - --entitlements build/entitlements.mac.plist "dist/mac/Thru Track.app"
open "dist/mac/Thru Track.app"
```

Re-run both commands (rebuild, then re-sign) after any source change — this is a static build, not a live-reloading one.

### macOS Local Network permission (phone-upload / QR features)

The phone-to-desktop upload features (photos and GPX tracks) run a short-lived local HTTP server, which requires the OS-level "Local Network" permission (System Settings → Privacy & Security → Local Network). This permission is tied to the app's declared `NSLocalNetworkUsageDescription` (see `electron-builder.yml`'s `mac.extendInfo`) and a real code signature — **a raw `npm run dev` process often never triggers the permission prompt at all**, silently dropping incoming connections instead. Test these features against a packaged build (see above), not dev mode.

If a phone-upload session times out even against a packaged, permission-granted build, check whether a VPN client (Mullvad and similar privacy-focused VPNs are common culprits) is running with a strict local-network-blocking firewall/kill-switch — it can silently drop all LAN traffic, including this server's, independent of any of the app's own settings.

## License

MIT — see [`LICENSE`](./LICENSE).
