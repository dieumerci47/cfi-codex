import { createContext, useContext, useEffect, useRef, useState } from 'react'
import posthog, { isPostHogConfigured, posthogLogger } from '@/lib/posthog'
import { supabase } from '@/lib/supabase'

const AuthContext = createContext({
  session: null,
  user: null,
  loading: true,
  signOut: async () => {},
})

/**
 * Fournit la session Supabase à toute l'app et réagit aux changements d'auth.
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const identifiedUserId = useRef(null)

  useEffect(() => {
    let mounted = true

    const syncSession = (nextSession) => {
      if (!mounted) return

      const nextUser = nextSession?.user

      if (isPostHogConfigured) {
        if (!nextUser && identifiedUserId.current) {
          posthog.reset()
          identifiedUserId.current = null
          posthogLogger.info('auth_session_ended')
        } else if (nextUser?.id && nextUser.id !== identifiedUserId.current) {
          const isAccountSwitch = Boolean(identifiedUserId.current)
          if (isAccountSwitch) posthog.reset()
          posthog.identify(nextUser.id, {
            email: nextUser.email,
            name: nextUser.user_metadata?.full_name ?? nextUser.user_metadata?.name,
          })
          identifiedUserId.current = nextUser.id
          posthogLogger.info('auth_session_identified', { is_account_switch: isAccountSwitch })
        }
      }

      setSession(nextSession)
      // Autorise les abonnements Realtime (chat) avec le JWT de l'utilisateur.
      if (nextSession) supabase.realtime.setAuth(nextSession.access_token)
      setLoading(false)
    }

    supabase.auth.getSession().then(({ data }) => {
      syncSession(data.session)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      syncSession(nextSession)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  const value = {
    session,
    user: session?.user ?? null,
    loading,
    signOut: () => supabase.auth.signOut(),
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  return useContext(AuthContext)
}
