import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { locale, t } from '../i18n.ts'
import { App } from './App.tsx'
import './index.css'

document.documentElement.lang = locale
document.title = t('appTitle')

const container = document.getElementById('root')
if (!container) throw new Error('viewer.html is missing the #root element')

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
