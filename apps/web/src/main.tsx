import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { COMPANY } from '@cockpit/shared'
import '@fontsource-variable/inter'
import '@fontsource-variable/caveat'
import './index.css'
import App from './App.tsx'

document.title = `Cockpit x ${COMPANY.name}`

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
