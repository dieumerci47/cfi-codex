import { lazy } from 'react'
import { Route, Routes } from 'react-router-dom'
import AdminLayout from '@/admin/AdminLayout'
import { ProtectedAdminRoute } from '@/admin/ProtectedAdminRoute'

const DashboardPage = lazy(() => import('@/admin/pages/DashboardPage'))
const UsersPage = lazy(() => import('@/admin/pages/UsersPage'))
const UserDetailPage = lazy(() => import('@/admin/pages/UserDetailPage'))
const CollectionsAdminPage = lazy(() => import('@/admin/pages/CollectionsAdminPage'))
const CollectionAdminDetailPage = lazy(() => import('@/admin/pages/CollectionAdminDetailPage'))
const PostsAdminPage = lazy(() => import('@/admin/pages/PostsAdminPage'))
const StatusesAdminPage = lazy(() => import('@/admin/pages/StatusesAdminPage'))
const ReportsPage = lazy(() => import('@/admin/pages/ReportsPage'))
const FeedbackPage = lazy(() => import('@/admin/pages/FeedbackPage'))
const SubjectsPage = lazy(() => import('@/admin/pages/SubjectsPage'))
const AnnouncementsPage = lazy(() => import('@/admin/pages/AnnouncementsPage'))
const AuditPage = lazy(() => import('@/admin/pages/AuditPage'))
const SettingsPage = lazy(() => import('@/admin/pages/SettingsPage'))

/** Routes /admin/* — tout ce module est chargé à la demande (bundle séparé). */
export default function AdminApp() {
  return (
    <ProtectedAdminRoute>
      <Routes>
        <Route element={<AdminLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="users/:id" element={<UserDetailPage />} />
          <Route path="collections" element={<CollectionsAdminPage />} />
          <Route path="collections/:id" element={<CollectionAdminDetailPage />} />
          <Route path="posts" element={<PostsAdminPage />} />
          <Route path="statuses" element={<StatusesAdminPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="feedback" element={<FeedbackPage />} />
          <Route path="subjects" element={<SubjectsPage />} />
          <Route path="announcements" element={<AnnouncementsPage />} />
          <Route path="audit" element={<AuditPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<DashboardPage />} />
        </Route>
      </Routes>
    </ProtectedAdminRoute>
  )
}
