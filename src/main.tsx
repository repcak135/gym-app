import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './theme/tokens.css'
import './theme/global.css'
import './theme/motion.css'
import App from './App.tsx'
import { requestPersistentStorage } from './data/storage'
import { startSeeding } from './data/exercises'
import { listenForInstallPrompt } from './data/installGuide'
import { applyTheme } from './theme/themes'
import { getSettings } from './data/settings'
import { presetHasSound, setBreakSilent, setSoundWanted } from './audio/beep'
import { registerWorker } from './errors/registration'
import { installErrorReporting, setErrorReports } from './errors/reporter'
import { initLang, storedLang } from './i18n/lang'

installErrorReporting()
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', registerWorker, { once: true })
}
applyTheme()
listenForInstallPrompt()

function start() {
  void requestPersistentStorage()
  startSeeding()
  // Before the first tap: with sound off the app must never start audio (iPhone would pause music).
  void getSettings().then((s) => {
    setSoundWanted(presetHasSound(s.restSoundPreset))
    setBreakSilent(!!s.restSoundBreaksSilent)
    setErrorReports(s.errorReports !== false)
  }).catch(() => {})

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

// First start of 0.9.25+: existing users stay Polish, a new install follows the phone (spec
// 2026-12-03). Decided before anything opens the database, or a new install would look existing.
// A chosen language (every start after the first) renders at once, with no wait.
if (storedLang()) start()
else void initLang().catch(() => false).then((reload) => {
  if (reload) location.reload()
  else start()
})
