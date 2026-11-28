import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'

import './index.css'
import App from './App.jsx'
import { queryClient } from '@/lib/queryClient'
import { ThemeProvider } from '@/components/theme-provider'
import { AccentProvider } from '@/components/accent-provider'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { ConfirmProvider } from '@/components/ConfirmProvider'
import { Toaster } from '@/components/ui/sonner'
import { registerPushSW } from '@/lib/push'

// Enregistre le service worker (Web Push + PWA). Sans effet si non supporté.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    registerPushSW()
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider defaultTheme="dark">
      <AccentProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <BrowserRouter>
              <ConfirmProvider>
                <App />
              </ConfirmProvider>
              <Toaster position="top-center" richColors />
            </BrowserRouter>
          </AuthProvider>
        </QueryClientProvider>
      </AccentProvider>
    </ThemeProvider>
  </StrictMode>,
)
