import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { identifyUser, resetUser } from '@/lib/analytics'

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

  useEffect(() => {
    let mounted = true

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      setSession(data.session)
      // Autorise les abonnements Realtime (chat) avec le JWT de l'utilisateur.
      if (data.session) supabase.realtime.setAuth(data.session.access_token)
      setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'SIGNED_OUT') resetUser()
      setSession(nextSession)
      if (nextSession) supabase.realtime.setAuth(nextSession.access_token)
      setLoading(false)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  // Mesure d'audience : événements rattachés au compte (id seulement).
  const userId = session?.user?.id
  useEffect(() => {
    if (userId) identifyUser(userId)
  }, [userId])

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
