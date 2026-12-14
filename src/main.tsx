import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './app.css'
import App from './App'
import { initializeI18n } from './i18n'

// Before the first render, so `<html lang>` is the language the app is about to
// draw in rather than the one the document was served with.
void initializeI18n()

const root = createRoot(document.getElementById('root')!)

if (import.meta.env.DEV && window.location.pathname.startsWith('/dev')) {
  // The screen gallery, for checking a screen against the design's SVG. It is a
  // dev-only route and is dropped from the build.
  void import('./dev/Gallery').then(({ Gallery }) => root.render(<Gallery />))
} else {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  // Registered only in the built app: in dev the service worker would serve
  // yesterday's modules back to the dev server.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    void navigator.serviceWorker.register('/sw.js')
  }
}
