import { useEffect, useState } from 'react'
import TripList from './components/TripList'
import TrackList from './components/TrackList'
import HowTo from './components/HowTo'
import { applyTheme, toggleTheme, getThemeOverride, getThemeForTime, type Theme } from './theme'
import { SunIcon, MoonIcon } from './icons'
import type { Trip } from '../../shared/types'

const THEME_RECHECK_INTERVAL_MS = 60_000

function App(): React.JSX.Element {
  const [selectedTrip, setSelectedTrip] = useState<Trip | null>(null)
  const [showHowTo, setShowHowTo] = useState(false)
  const [theme, setTheme] = useState<Theme>(() => getThemeOverride() ?? getThemeForTime())

  useEffect(() => {
    const interval = setInterval(() => {
      applyTheme()
      setTheme((document.documentElement.dataset.theme as Theme | undefined) ?? 'dark')
    }, THEME_RECHECK_INTERVAL_MS)
    return () => clearInterval(interval)
  }, [])

  const handleToggleTheme = (): void => {
    setTheme(toggleTheme())
  }

  const page = showHowTo ? (
    <HowTo onBack={() => setShowHowTo(false)} />
  ) : selectedTrip ? (
    <TrackList trip={selectedTrip} onBack={() => setSelectedTrip(null)} />
  ) : (
    <TripList onSelectTrip={setSelectedTrip} onShowHowTo={() => setShowHowTo(true)} />
  )

  return (
    <>
      {page}
      <button
        type="button"
        className="theme-toggle"
        onClick={handleToggleTheme}
        aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      >
        {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
      </button>
    </>
  )
}

export default App
