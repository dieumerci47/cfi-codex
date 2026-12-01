import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { Analytics } from '@vercel/analytics/react'

import './index.css'
import App from './App.jsx'
import { queryClient } from '@/lib/queryClient'
import { ThemeProvider } from '@/components/theme-provider'
import { AccentProvider } from '@/components/accent-provider'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { ConfirmProvider } from '@/components/ConfirmProvider'
import { ReportProvider } from '@/components/social/ReportDialog'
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
                <ReportProvider>
                  <App />
                </ReportProvider>
              </ConfirmProvider>
              <Toaster position="top-center" richColors />
              {/* Vercel Web Analytics : visites et pages vues (actif en prod uniquement) */}
              <Analytics />
            </BrowserRouter>
          </AuthProvider>
        </QueryClientProvider>
      </AccentProvider>
    </ThemeProvider>
  </StrictMode>,
)
