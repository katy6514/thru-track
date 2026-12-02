export type Theme = 'light' | 'dark'

// A fixed local-time split rather than real sunrise/sunset — actual sunrise/sunset would need
// geolocation plus a network lookup, which cuts against this app's local-first, no-network-
// dependency design principle. 6am-6pm covers typical daylight hours closely enough without either.
export const LIGHT_START_HOUR = 6
export const LIGHT_END_HOUR = 18

const THEME_OVERRIDE_KEY = 'thru-track-theme-override'

export function getThemeForTime(date: Date = new Date()): Theme {
  const hour = date.getHours()
  return hour >= LIGHT_START_HOUR && hour < LIGHT_END_HOUR ? 'light' : 'dark'
}

// Once a hiker explicitly picks a theme via toggleTheme below, it sticks regardless of time of
// day — only someone who's never touched the toggle gets the automatic day/night switch. Wrapped
// in try/catch since localStorage can throw (e.g. a disabled/cleared site data state) and losing
// the override shouldn't break theming — it just falls back to the automatic behavior.
export function getThemeOverride(): Theme | null {
  try {
    const stored = localStorage.getItem(THEME_OVERRIDE_KEY)
    return stored === 'light' || stored === 'dark' ? stored : null
  } catch {
    return null
  }
}

export function applyTheme(theme: Theme = getThemeOverride() ?? getThemeForTime()): void {
  document.documentElement.dataset.theme = theme
}

// Flips the currently-applied theme and persists it as an explicit override, so the periodic
// re-check in App.tsx (and the next app launch) keeps using this choice instead of recomputing
// from the clock.
export function toggleTheme(): Theme {
  const current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
  const next: Theme = current === 'dark' ? 'light' : 'dark'
  try {
    localStorage.setItem(THEME_OVERRIDE_KEY, next)
  } catch {
    // Theme still applies for this session even if it can't be persisted.
  }
  applyTheme(next)
  return next
}
