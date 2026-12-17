import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

import App from './App.tsx'
import { AuthProvider } from './auth/AuthContext.tsx'
import axios from 'axios'

axios.interceptors.request.use(config => {
  const token = localStorage.getItem('tuxnet-access-token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js') })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider><App /></AuthProvider>
  </StrictMode>,
)
