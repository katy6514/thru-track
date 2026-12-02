import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { getThemeForTime, getThemeOverride } from './theme'

describe('getThemeForTime', () => {
  it('returns light in the morning', () => {
    expect(getThemeForTime(new Date('2026-07-01T08:00:00'))).toBe('light')
  })

  it('returns light right up to the evening boundary', () => {
    expect(getThemeForTime(new Date('2026-07-01T17:59:00'))).toBe('light')
  })

  it('returns dark at night', () => {
    expect(getThemeForTime(new Date('2026-07-01T22:00:00'))).toBe('dark')
  })

  it('returns dark in the early morning before the light boundary', () => {
    expect(getThemeForTime(new Date('2026-07-01T05:59:00'))).toBe('dark')
  })

  it('switches to light exactly at the start hour', () => {
    expect(getThemeForTime(new Date('2026-07-01T06:00:00'))).toBe('light')
  })

  it('switches to dark exactly at the end hour', () => {
    expect(getThemeForTime(new Date('2026-07-01T18:00:00'))).toBe('dark')
  })
})

// This test environment (vitest run inside Electron's Node runtime, not a browser/jsdom) has no
// global `localStorage` of its own — a minimal in-memory fake stands in for it, just enough to
// exercise getThemeOverride's own parsing/fallback logic without needing a real DOM.
describe('getThemeOverride', () => {
  const originalLocalStorage = globalThis.localStorage

  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key)
    })
  })

  afterEach(() => {
    vi.stubGlobal('localStorage', originalLocalStorage)
  })

  it('returns null when nothing has been stored yet', () => {
    expect(getThemeOverride()).toBeNull()
  })

  it('returns the stored override', () => {
    localStorage.setItem('thru-track-theme-override', 'dark')
    expect(getThemeOverride()).toBe('dark')
    localStorage.setItem('thru-track-theme-override', 'light')
    expect(getThemeOverride()).toBe('light')
  })

  it('treats a garbage stored value as no override', () => {
    localStorage.setItem('thru-track-theme-override', 'solarized')
    expect(getThemeOverride()).toBeNull()
  })

  it('falls back to null if localStorage throws', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked')
      }
    })
    expect(getThemeOverride()).toBeNull()
  })
})
