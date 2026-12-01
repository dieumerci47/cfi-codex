import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

/**
 * Hooks du back-office. Toute la sécurité vit côté base : chaque RPC
 * `admin_*` vérifie `is_admin()` et journalise. Ici on ne fait qu'appeler.
 */

async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw error
  return data
}

const toISODate = (d) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60_000)
  return z.toISOString().slice(0, 10)
}
export { toISODate }

/* ------------------------------------------------------------------ */
/* Statistiques                                                        */
/* ------------------------------------------------------------------ */
export function useAdminStats(from, to) {
  return useQuery({
    queryKey: ['admin', 'stats', from, to],
    queryFn: () => rpc('admin_stats', { p_from: from, p_to: to }),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  })
}

/** Petits compteurs pour les pastilles de la sidebar. */
export function useAdminBadges() {
  return useQuery({
    queryKey: ['admin', 'badges'],
    staleTime: 30_000,
    refetchInterval: 60_000,
    queryFn: async () => {
      const [r, f] = await Promise.all([
        supabase
          .from('reports')
          .select('id', { count: 'exact', head: true })
          .in('status', ['open', 'in_review']),
        supabase
          .from('feedback')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'new'),
      ])
      if (r.error) throw r.error
      if (f.error) throw f.error
      return { reports: r.count ?? 0, feedback: f.count ?? 0 }
    },
  })
}

/* ------------------------------------------------------------------ */
/* Utilisateurs                                                        */
/* ------------------------------------------------------------------ */
export function useAdminUsers(params) {
  return useQuery({
    queryKey: ['admin', 'users', params],
    placeholderData: keepPreviousData,
    queryFn: () =>
      rpc('admin_list_users', {
        p_search: params.search || null,
        p_promo: params.promo || null,
        p_role: params.role || null,
        p_verified: params.verified ?? null,
        p_banned: params.banned ?? null,
        p_sort: params.sort || 'recent',
        p_limit: params.limit ?? 25,
        p_offset: params.offset ?? 0,
      }),
  })
}

export function useAdminUser(id) {
  return useQuery({
    queryKey: ['admin', 'user', id],
    enabled: !!id,
    queryFn: () => rpc('admin_user_detail', { p_user: id }),
  })
}

/** Promos connues (pour filtres / annonces). */
export function usePromos() {
  return useQuery({
    queryKey: ['admin', 'promos'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('promo')
        .not('promo', 'is', null)
      if (error) throw error
      const counts = new Map()
      for (const { promo } of data) {
        const p = promo?.trim()
        if (p) counts.set(p, (counts.get(p) ?? 0) + 1)
      }
      return [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([promo, count]) => ({ promo, count }))
    },
  })
}

/** Mutation admin générique : appelle la RPC puis invalide le cache admin. */
function useAdminMutation(name, mapArgs, extraKeys = []) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (vars) => rpc(name, mapArgs(vars)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin'] })
      for (const k of extraKeys) qc.invalidateQueries({ queryKey: k })
    },
  })
}

export const useSetVerified = () =>
  useAdminMutation('admin_set_verified', ({ id, value }) => ({
    p_user: id,
    p_value: value,
  }), [['profile']])

export const useSetRole = () =>
  useAdminMutation('admin_set_role', ({ id, role }) => ({ p_user: id, p_role: role }))

export const useBanUser = () =>
  useAdminMutation('admin_ban_user', ({ id, reason }) => ({ p_user: id, p_reason: reason }))

export const useUnbanUser = () =>
  useAdminMutation('admin_unban_user', ({ id }) => ({ p_user: id }))

export const useRevokeSessions = () =>
  useAdminMutation('admin_revoke_sessions', ({ id }) => ({ p_user: id }))

export const useAdminUpdateProfile = () =>
  useAdminMutation(
    'admin_update_profile',
    ({ id, full_name, promo, bio, remove_avatar }) => ({
      p_user: id,
      p_full_name: full_name,
      p_promo: promo,
      p_bio: bio,
      p_remove_avatar: !!remove_avatar,
    }),
    [['profile']],
  )

export const useDeleteUser = () =>
  useAdminMutation('admin_delete_user', ({ id }) => ({ p_user: id }))

/* ------------------------------------------------------------------ */
/* Cours                                                               */
/* ------------------------------------------------------------------ */
export function useAdminCollections(params) {
  return useQuery({
    queryKey: ['admin', 'collections', params],
    placeholderData: keepPreviousData,
    queryFn: () =>
      rpc('admin_list_collections', {
        p_search: params.search || null,
        p_subject: params.subject || null,
        p_visibility: params.visibility || null,
        p_featured: params.featured ?? null,
        p_owner: params.owner || null,
        p_sort: params.sort || 'recent',
        p_limit: params.limit ?? 24,
        p_offset: params.offset ?? 0,
      }),
  })
}

/** Détail d'un cours (lecture admin via RLS `admin_select`). */
export function useAdminCollection(id) {
  return useQuery({
    queryKey: ['admin', 'collection', id],
    enabled: !!id,
    queryFn: async () => {
      const [{ data: coll, error: e1 }, { data: resources, error: e2 }, { data: members, error: e3 }] =
        await Promise.all([
          supabase
            .from('collections')
            .select(
              '*, subject:subjects(id, name, code), owner:profiles!collections_owner_id_fkey(id, username, full_name, avatar_url, is_verified)',
            )
            .eq('id', id)
            .maybeSingle(),
          supabase
            .from('resources')
            .select('id, parent_id, kind, name, storage_path, mime_type, size_bytes, note_content, created_at, updated_at')
            .eq('collection_id', id)
            .order('kind')
            .order('name'),
          supabase
            .from('collection_members')
            .select('role, created_at, user:profiles(id, username, full_name, avatar_url, is_verified)')
            .eq('collection_id', id),
        ])
      if (e1) throw e1
      if (e2) throw e2
      if (e3) throw e3
      return { collection: coll, resources: resources ?? [], members: members ?? [] }
    },
  })
}

export const useSetCollectionVisibility = () =>
  useAdminMutation('admin_set_collection_visibility', ({ id, visibility }) => ({
    p_id: id,
    p_visibility: visibility,
  }), [['collections']])

export const useFeatureCollection = () =>
  useAdminMutation('admin_feature_collection', ({ id, value }) => ({ p_id: id, p_value: value }))

export const useAdminUpdateCollection = () =>
  useAdminMutation(
    'admin_update_collection',
    ({ id, title, description, subject_id }) => ({
      p_id: id,
      p_title: title,
      p_description: description,
      p_subject_id: subject_id || null,
    }),
    [['collections']],
  )

export const useAdminDeleteCollection = () =>
  useAdminMutation('admin_delete_collection', ({ id }) => ({ p_id: id }), [['collections']])

export const useAdminDeleteResource = () =>
  useAdminMutation('admin_delete_resource', ({ id }) => ({ p_id: id }), [['resources']])

/* ------------------------------------------------------------------ */
/* Publications / commentaires / statuts                               */
/* ------------------------------------------------------------------ */
export function useAdminPosts(params) {
  return useQuery({
    queryKey: ['admin', 'posts', params],
    placeholderData: keepPreviousData,
    queryFn: () =>
      rpc('admin_list_posts', {
        p_search: params.search || null,
        p_sort: params.sort || 'recent',
        p_limit: params.limit ?? 20,
        p_offset: params.offset ?? 0,
      }),
  })
}

export function useAdminPostComments(postId) {
  return useQuery({
    queryKey: ['admin', 'post-comments', postId],
    enabled: !!postId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('comments')
        .select('id, body, created_at, author:profiles!comments_author_id_fkey(id, username, full_name, avatar_url, is_verified)')
        .eq('post_id', postId)
        .order('created_at')
      if (error) throw error
      return data
    },
  })
}

export const useAdminDeletePost = () =>
  useAdminMutation('admin_delete_post', ({ id }) => ({ p_id: id }), [['feed'], ['posts']])

export const useAdminDeleteComment = () =>
  useAdminMutation('admin_delete_comment', ({ id }) => ({ p_id: id }), [['comments']])

export function useAdminStatuses(activeOnly = true) {
  return useQuery({
    queryKey: ['admin', 'statuses', activeOnly],
    queryFn: () => rpc('admin_list_statuses', { p_active_only: activeOnly }),
  })
}

export const useAdminDeleteStatus = () =>
  useAdminMutation('admin_delete_status', ({ id }) => ({ p_id: id }), [['statuses']])

/* ------------------------------------------------------------------ */
/* Signalements                                                        */
/* ------------------------------------------------------------------ */
export function useAdminReports(params) {
  return useQuery({
    queryKey: ['admin', 'reports', params],
    placeholderData: keepPreviousData,
    queryFn: () =>
      rpc('admin_list_reports', {
        p_status: params.status || null,
        p_type: params.type || null,
        p_limit: params.limit ?? 30,
        p_offset: params.offset ?? 0,
      }),
  })
}

export const useResolveReport = () =>
  useAdminMutation('admin_resolve_report', ({ id, status }) => ({ p_id: id, p_status: status }))

export function useReportedMessage() {
  return useMutation({
    mutationFn: (reportId) => rpc('admin_report_message', { p_report: reportId }),
  })
}

export const useDeleteReportedMessage = () =>
  useAdminMutation('admin_delete_reported_message', ({ reportId }) => ({ p_report: reportId }))

/* ------------------------------------------------------------------ */
/* Matières                                                            */
/* ------------------------------------------------------------------ */
export function useAdminSubjects() {
  return useQuery({
    queryKey: ['admin', 'subjects'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('subjects')
        .select('*, collections(count)')
        .order('name')
      if (error) throw error
      return data.map((s) => ({ ...s, usage: s.collections?.[0]?.count ?? 0 }))
    },
  })
}

export const useUpsertSubject = () =>
  useAdminMutation(
    'admin_upsert_subject',
    ({ id, code, name, color }) => ({
      p_id: id ?? null,
      p_code: code ?? '',
      p_name: name,
      p_color: color ?? null,
    }),
    [['subjects']],
  )

export const useDeleteSubject = () =>
  useAdminMutation(
    'admin_delete_subject',
    ({ id, reassignTo }) => ({ p_id: id, p_reassign_to: reassignTo ?? null }),
    [['subjects']],
  )

/* ------------------------------------------------------------------ */
/* Annonces                                                            */
/* ------------------------------------------------------------------ */
export function useAnnouncements() {
  return useQuery({
    queryKey: ['admin', 'announcements'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('announcements')
        .select('*, author:profiles!announcements_author_id_fkey(id, username, full_name, avatar_url)')
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) throw error
      return data
    },
  })
}

export const useBroadcast = () =>
  useAdminMutation('admin_broadcast', ({ title, body, audience, promo }) => ({
    p_title: title,
    p_body: body,
    p_audience: audience,
    p_promo: promo || null,
  }))

/* ------------------------------------------------------------------ */
/* Audit                                                               */
/* ------------------------------------------------------------------ */
export function useAuditLog({ action, adminId, from, to, limit = 50, offset = 0 }) {
  return useQuery({
    queryKey: ['admin', 'audit', { action, adminId, from, to, limit, offset }],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let q = supabase
        .from('admin_audit_log')
        .select('*, admin:profiles!admin_audit_log_admin_id_fkey(id, username, full_name, avatar_url)', {
          count: 'exact',
        })
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1)
      if (action) q = q.like('action', `${action}%`)
      if (adminId) q = q.eq('admin_id', adminId)
      if (from) q = q.gte('created_at', from)
      if (to) q = q.lt('created_at', to)
      const { data, error, count } = await q
      if (error) throw error
      return { rows: data, total: count ?? 0 }
    },
  })
}

export function useAdminList() {
  return useQuery({
    queryKey: ['admin', 'admins'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, username, full_name, avatar_url, role')
        .in('role', ['admin', 'superadmin'])
      if (error) throw error
      return data
    },
  })
}

/* ------------------------------------------------------------------ */
/* Paramètres                                                          */
/* ------------------------------------------------------------------ */
export { useAppSettings } from '@/lib/queries/settings'

export function useSetSetting() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ key, value }) => rpc('admin_set_setting', { p_key: key, p_value: value }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['app-settings'] })
      qc.invalidateQueries({ queryKey: ['admin', 'audit'] })
    },
  })
}

/* ------------------------------------------------------------------ */
/* Avis des membres                                                    */
/* ------------------------------------------------------------------ */
export function useAdminFeedback(params) {
  return useQuery({
    queryKey: ['admin', 'feedback', params],
    placeholderData: keepPreviousData,
    queryFn: () =>
      rpc('admin_list_feedback', {
        p_status: params.status || null,
        p_category: params.category || null,
        p_search: params.search || null,
        p_limit: params.limit ?? 30,
        p_offset: params.offset ?? 0,
      }),
  })
}

export const useSetFeedbackStatus = () =>
  useAdminMutation('admin_set_feedback_status', ({ id, status, note }) => ({
    p_id: id,
    p_status: status,
    p_note: note ?? null,
  }))

export const useDeleteFeedback = () =>
  useAdminMutation('admin_delete_feedback', ({ id }) => ({ p_id: id }))

export { useReportContent } from '@/lib/queries/reports'
