import { Navigate } from 'react-router-dom'
import { useMyProfile } from '@/lib/queries/profile'
import { FullScreenLoader } from '@/components/FullScreenLoader'

const isAdminRole = (role) => role === 'admin' || role === 'superadmin'

/**
 * Garde de confort côté client : la vraie protection est en base (RLS +
 * RPC `admin_*` qui vérifient `is_admin()`). Ici on évite seulement
 * d'afficher l'interface à un non-admin.
 */
export function ProtectedAdminRoute({ children }) {
  const { data: profile, isLoading } = useMyProfile()
  if (isLoading) return <FullScreenLoader label="Vérification des droits…" />
  if (!isAdminRole(profile?.role)) return <Navigate to="/app" replace />
  return children
}
