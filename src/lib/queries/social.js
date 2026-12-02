import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthProvider'
import { PROFILE_FIELDS } from '@/lib/queries/fragments'
import { parseYouTubeId } from '@/lib/youtube'

const POST_MEDIA_BUCKET = 'post-media'

// Compteurs lus depuis les colonnes dénormalisées (plus d'agrégation à la lecture).
const POST_SELECT =
  `*, author:profiles!posts_author_id_fkey(${PROFILE_FIELDS}), ` +
  'collection:collections(id, title, visibility, ' +
  'subject:subjects(code), ' +
  'owner:profiles!collections_owner_id_fkey(username), ' +
  'resources(count)), ' +
  'media:post_media(id, storage_path)'

const FOR_YOU_LIMIT = 150 // posts classés d'un coup par feed_for_you
const FEED_PAGE = 15 // posts hydratés par page
const FOR_YOU_WINDOW_MS = 14 * 24 * 60 * 60 * 1000 // fenêtre de feed_for_you : 14 jours

/** Met en forme une ligne post : URLs média + liked_by_me (via un Set). */
function shapePost(row, likedSet) {
  return {
    ...row,
    like_count: row.like_count ?? 0,
    comment_count: row.comment_count ?? 0,
    liked_by_me: likedSet?.has(row.id) ?? false,
    media: (row.media ?? []).map((m) => ({
      ...m,
      url: supabase.storage.from(POST_MEDIA_BUCKET).getPublicUrl(m.storage_path)
        .data.publicUrl,
    })),
  }
}

/** Hydrate une liste d'IDs (dans l'ordre) → posts complets + liked_by_me. */
async function hydratePosts(ids, myId) {
  if (!ids.length) return []
  const [{ data, error }, { data: myLikes }] = await Promise.all([
    supabase.from('posts').select(POST_SELECT).in('id', ids),
    myId
      ? supabase
          .from('likes')
          .select('post_id')
          .eq('user_id', myId)
          .in('post_id', ids)
      : Promise.resolve({ data: [] }),
  ])
  if (error) throw error
  const likedSet = new Set((myLikes ?? []).map((l) => l.post_id))
  const byId = new Map(data.map((p) => [p.id, p]))
  return ids
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((row) => shapePost(row, likedSet))
}

/**
 * Patche chaque post des caches feed + user-posts avec `fn` et renvoie les
 * états précédents (paires [key, data]) pour pouvoir annuler en cas d'erreur.
 */
function patchPostCaches(qc, fn) {
  const prev = [
    ...qc.getQueriesData({ queryKey: ['feed'] }),
    ...qc.getQueriesData({ queryKey: ['user-posts'] }),
  ]
  qc.setQueriesData({ queryKey: ['feed'] }, (d) => mapPosts(d, fn))
  qc.setQueriesData({ queryKey: ['user-posts'] }, (d) => mapPosts(d, fn))
  return prev
}

/** Applique `fn` à chaque post — cache plat (tableau) OU paginé (infinite query). */
function mapPosts(data, fn) {
  if (!data) return data
  if (Array.isArray(data)) return data.map(fn)
  if (data.pages) {
    return {
      ...data,
      pages: data.pages.map((pg) =>
        pg && Array.isArray(pg.posts) ? { ...pg, posts: pg.posts.map(fn) } : pg,
      ),
    }
  }
  return data
}

/**
 * Feed, deux modes :
 *  - 'foryou'    : classement « Pour toi » (RPC feed_for_you, 14 derniers
 *                  jours, 150 posts classés d'un coup puis affichés par pages
 *                  → ordre stable au défilement), puis chronologique au-delà ;
 *  - 'following' : chronologique strict (gens suivis + soi).
 * Chaque post « Pour toi » porte `feed_source` et `feed_reason`.
 */
export function useFeed(mode = 'foryou') {
  const { user } = useAuth()
  return useInfiniteQuery({
    queryKey: ['feed', user?.id, mode],
    enabled: !!user?.id,
    initialPageParam:
      mode === 'foryou'
        ? { mode: 'ranked', rows: null }
        : { mode: 'chrono', before: null, followingOnly: true },
    queryFn: async ({ pageParam }) => {
      if (pageParam.mode === 'ranked') {
        let rows = pageParam.rows
        if (!rows) {
          const { data, error } = await supabase.rpc('feed_for_you', {
            p_limit: FOR_YOU_LIMIT,
          })
          if (error) throw error
          rows = data ?? []
        }
        const page = rows.slice(0, FEED_PAGE)
        const rest = rows.slice(FEED_PAGE)
        const meta = new Map(page.map((r) => [r.post_id, r]))
        const posts = (
          await hydratePosts(
            page.map((r) => r.post_id),
            user.id,
          )
        ).map((p) => ({
          ...p,
          feed_source: meta.get(p.id)?.source ?? null,
          feed_reason: meta.get(p.id)?.reason ?? null,
        }))
        return {
          posts,
          nextParam: rest.length
            ? { mode: 'ranked', rows: rest }
            : {
                mode: 'chrono',
                before: new Date(Date.now() - FOR_YOU_WINDOW_MS).toISOString(),
                followingOnly: false,
              },
        }
      }

      const { data, error } = await supabase.rpc('feed_chrono', {
        p_before: pageParam.before ?? new Date().toISOString(),
        p_limit: FEED_PAGE,
        p_following_only: pageParam.followingOnly,
      })
      if (error) throw error
      const rows = data ?? []
      const posts = await hydratePosts(
        rows.map((r) => r.post_id),
        user.id,
      )
      const last = rows[rows.length - 1]
      return {
        posts,
        nextParam:
          rows.length < FEED_PAGE
            ? undefined
            : {
                mode: 'chrono',
                before: last.created_at,
                followingOnly: pageParam.followingOnly,
              },
      }
    },
    getNextPageParam: (lastPage) => lastPage.nextParam,
  })
}

/** Posts d'un utilisateur donné. */
export function useUserPosts(userId) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['user-posts', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('posts')
        .select(POST_SELECT)
        .eq('author_id', userId)
        .order('created_at', { ascending: false })
      if (error) throw error
      const ids = data.map((p) => p.id)
      let likedSet = new Set()
      if (user?.id && ids.length) {
        const { data: myLikes } = await supabase
          .from('likes')
          .select('post_id')
          .eq('user_id', user.id)
          .in('post_id', ids)
        likedSet = new Set((myLikes ?? []).map((l) => l.post_id))
      }
      return data.map((row) => shapePost(row, likedSet))
    },
  })
}

export function useCreatePost() {
  const { user } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    meta: {
      track: (v) => [
        'post_created',
        {
          has_text: Boolean(v.body?.trim()),
          photo_count: v.files?.length ?? 0,
          has_course: Boolean(v.collection_id),
          has_video: Boolean(parseYouTubeId(v.body)),
        },
      ],
    },
    mutationFn: async ({ body, files = [], collection_id }) => {
      const { data: post, error } = await supabase
        .from('posts')
        .insert({
          author_id: user.id,
          body: body?.trim() || null,
          collection_id: collection_id || null,
        })
        .select()
        .single()
      if (error) throw error

      for (const file of files) {
        const safe = file.name.replace(/[^\w.\-]+/g, '_')
        const path = `${user.id}/${Date.now()}-${safe}`
        const { error: upErr } = await supabase.storage
          .from(POST_MEDIA_BUCKET)
          .upload(path, file, { contentType: file.type })
        if (upErr) throw upErr
        const { error: mErr } = await supabase
          .from('post_media')
          .insert({ post_id: post.id, storage_path: path, kind: 'image' })
        if (mErr) throw mErr
      }
      return post
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['feed'] })
      qc.invalidateQueries({ queryKey: ['user-posts'] })
    },
  })
}

export function useDeletePost() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (postId) => {
      const { error } = await supabase.from('posts').delete().eq('id', postId)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['feed'] })
      qc.invalidateQueries({ queryKey: ['user-posts'] })
    },
  })
}

export function useToggleLike() {
  const { user } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    meta: { track: (v) => [v.liked ? 'post_unliked' : 'post_liked'] },
    mutationFn: async ({ postId, liked }) => {
      if (liked) {
        const { error } = await supabase
          .from('likes')
          .delete()
          .eq('post_id', postId)
          .eq('user_id', user.id)
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('likes')
          .insert({ post_id: postId, user_id: user.id })
        if (error) throw error
      }
    },
    // Mise à jour optimiste : on patche le cache tout de suite, sans recharger
    // le feed. Le compteur ±1 est exact, donc pas de refetch nécessaire.
    onMutate: async ({ postId, liked }) => {
      await qc.cancelQueries({ queryKey: ['feed'] })
      await qc.cancelQueries({ queryKey: ['user-posts'] })
      const patchOne = (p) =>
        p.id === postId
          ? {
              ...p,
              liked_by_me: !liked,
              like_count: Math.max(0, p.like_count + (liked ? -1 : 1)),
            }
          : p
      const prev = patchPostCaches(qc, patchOne)
      return { prev }
    },
    onError: (_e, _v, ctx) => {
      ctx?.prev?.forEach(([key, data]) => qc.setQueryData(key, data))
    },
  })
}

export function useComments(postId) {
  return useQuery({
    queryKey: ['comments', postId],
    enabled: !!postId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('comments')
        .select(`*, author:profiles(${PROFILE_FIELDS})`)
        .eq('post_id', postId)
        .order('created_at', { ascending: true })
      if (error) throw error
      return data
    },
  })
}

export function useAddComment(postId) {
  const { user } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    meta: { track: 'comment_created' },
    mutationFn: async (body) => {
      const { data, error } = await supabase
        .from('comments')
        .insert({ post_id: postId, author_id: user.id, body: body.trim() })
        .select()
        .single()
      if (error) throw error
      return data
    },
    // Optimiste : on affiche le commentaire et on incrémente le compteur tout
    // de suite, sans recharger le feed.
    onMutate: async (body) => {
      await qc.cancelQueries({ queryKey: ['comments', postId] })
      const me = qc.getQueryData(['profile', user.id])
      const optimistic = {
        id: `optimistic-${Date.now()}`,
        post_id: postId,
        author_id: user.id,
        body: body.trim(),
        created_at: new Date().toISOString(),
        author: {
          id: user.id,
          username: me?.username ?? 'moi',
          full_name: me?.full_name ?? null,
          avatar_url: me?.avatar_url ?? null,
          is_verified: me?.is_verified ?? false,
        },
        _optimistic: true,
      }
      const prevComments = qc.getQueryData(['comments', postId])
      qc.setQueryData(['comments', postId], (old) => [...(old ?? []), optimistic])

      const bumpOne = (p) =>
        p.id === postId
          ? { ...p, comment_count: (p.comment_count ?? 0) + 1 }
          : p
      const prev = patchPostCaches(qc, bumpOne)
      return { prevComments, prev }
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prevComments !== undefined)
        qc.setQueryData(['comments', postId], ctx.prevComments)
      ctx?.prev?.forEach(([key, data]) => qc.setQueryData(key, data))
    },
    // Resynchronise le vrai commentaire (id + horodatage serveur).
    onSuccess: () => qc.invalidateQueries({ queryKey: ['comments', postId] }),
  })
}

/** Supprime un commentaire (optimiste : retire + décrémente le compteur). */
export function useDeleteComment(postId) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (commentId) => {
      const { error } = await supabase.from('comments').delete().eq('id', commentId)
      if (error) throw error
    },
    onMutate: async (commentId) => {
      await qc.cancelQueries({ queryKey: ['comments', postId] })
      const prevComments = qc.getQueryData(['comments', postId])
      qc.setQueryData(['comments', postId], (old) =>
        (old ?? []).filter((c) => c.id !== commentId),
      )
      const decOne = (p) =>
        p.id === postId
          ? { ...p, comment_count: Math.max(0, (p.comment_count ?? 0) - 1) }
          : p
      const prev = patchPostCaches(qc, decOne)
      return { prevComments, prev }
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prevComments !== undefined)
        qc.setQueryData(['comments', postId], ctx.prevComments)
      ctx?.prev?.forEach(([key, data]) => qc.setQueryData(key, data))
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['comments', postId] }),
  })
}

// ---- FOLLOW ----------------------------------------------------
/**
 * Ensemble des IDs que je suis — une seule requête partagée par tous les
 * boutons « Suivre » (Explore, profils, feed). Mise en cache globalement, donc
 * l'état est exact dès le 1er rendu sur les pages revisitées (plus de flash
 * « Suivre » → « Abonné »).
 */
export function useMyFollowing() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['my-following', user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('follows')
        .select('following_id')
        .eq('follower_id', user.id)
      if (error) throw error
      return new Set(data.map((f) => f.following_id))
    },
  })
}

/**
 * Ensemble des ids qui ME suivent. Permet l'état « Suivre en retour » et
 * « Amis » (abonnement mutuel), façon Instagram.
 */
export function useMyFollowers() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['my-followers', user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('follows')
        .select('follower_id')
        .eq('following_id', user.id)
      if (error) throw error
      return new Set(data.map((f) => f.follower_id))
    },
  })
}

export function useFollowCounts(userId) {
  return useQuery({
    queryKey: ['follow-counts', userId],
    enabled: !!userId,
    queryFn: async () => {
      const [followers, following] = await Promise.all([
        supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('following_id', userId),
        supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('follower_id', userId),
      ])
      return {
        followers: followers.count ?? 0,
        following: following.count ?? 0,
      }
    },
  })
}

/** Liste des abonnés de `userId` (ceux qui le suivent). */
export function useFollowers(userId) {
  return useQuery({
    queryKey: ['followers-list', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('follows')
        .select(`profile:profiles!follows_follower_id_fkey(${PROFILE_FIELDS})`)
        .eq('following_id', userId)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data.map((r) => r.profile).filter(Boolean)
    },
  })
}

/** Liste des abonnements de `userId` (ceux qu'il suit). */
export function useFollowing(userId) {
  return useQuery({
    queryKey: ['following-list', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('follows')
        .select(`profile:profiles!follows_following_id_fkey(${PROFILE_FIELDS})`)
        .eq('follower_id', userId)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data.map((r) => r.profile).filter(Boolean)
    },
  })
}

export function useToggleFollow() {
  const { user } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    meta: { track: (v) => [v.following ? 'user_unfollowed' : 'user_followed'] },
    mutationFn: async ({ targetId, following }) => {
      if (following) {
        const { error } = await supabase
          .from('follows')
          .delete()
          .eq('follower_id', user.id)
          .eq('following_id', targetId)
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('follows')
          .insert({ follower_id: user.id, following_id: targetId })
        if (error) throw error
      }
    },
    // Optimiste sur l'ensemble « qui je suis » + le compteur d'abonnés.
    onMutate: async ({ targetId, following }) => {
      const followingKey = ['my-following', user?.id]
      const countsKey = ['follow-counts', targetId]
      await qc.cancelQueries({ queryKey: followingKey })
      await qc.cancelQueries({ queryKey: countsKey })
      const prevFollowing = qc.getQueryData(followingKey)
      const prevCounts = qc.getQueryData(countsKey)
      if (prevFollowing) {
        const next = new Set(prevFollowing)
        if (following) next.delete(targetId)
        else next.add(targetId)
        qc.setQueryData(followingKey, next)
      }
      if (prevCounts) {
        qc.setQueryData(countsKey, {
          ...prevCounts,
          followers: Math.max(0, prevCounts.followers + (following ? -1 : 1)),
        })
      }
      return { followingKey, countsKey, prevFollowing, prevCounts }
    },
    onError: (_e, _v, ctx) => {
      if (!ctx) return
      if (ctx.prevFollowing) qc.setQueryData(ctx.followingKey, ctx.prevFollowing)
      if (ctx.prevCounts) qc.setQueryData(ctx.countsKey, ctx.prevCounts)
    },
    // Réconciliation en arrière-plan des données dérivées côté serveur
    // (amitié = abonnement mutuel, feed des suivis). Non bloquant.
    onSettled: (_d, _e, { targetId }) => {
      qc.invalidateQueries({ queryKey: ['feed'] })
      qc.invalidateQueries({ queryKey: ['is-friend'] })
      qc.invalidateQueries({ queryKey: ['friends'] })
      qc.invalidateQueries({ queryKey: ['follow-counts', targetId] })
    },
  })
}

/** Amis = abonnement mutuel. Utilisé pour démarrer une conversation. */
export function useFriends(search = '') {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['friends', user?.id, search],
    enabled: !!user?.id,
    queryFn: async () => {
      const [following, followers] = await Promise.all([
        supabase.from('follows').select('following_id').eq('follower_id', user.id),
        supabase.from('follows').select('follower_id').eq('following_id', user.id),
      ])
      if (following.error) throw following.error
      if (followers.error) throw followers.error

      const followingSet = new Set(following.data.map((f) => f.following_id))
      const friendIds = followers.data
        .map((f) => f.follower_id)
        .filter((id) => followingSet.has(id))
      if (friendIds.length === 0) return []

      let query = supabase
        .from('profiles')
        .select('id, username, full_name, avatar_url, promo, is_verified')
        .in('id', friendIds)
      if (search.trim()) {
        query = query.or(
          `username.ilike.%${search}%,full_name.ilike.%${search}%`,
        )
      }
      const { data, error } = await query.order('full_name')
      if (error) throw error
      return data
    },
  })
}

/** Suis-je ami (abonnement mutuel) avec cet utilisateur ? */
export function useIsFriend(targetId) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['is-friend', user?.id, targetId],
    enabled: !!user?.id && !!targetId && user.id !== targetId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('are_friends', {
        a: user.id,
        b: targetId,
      })
      if (error) throw error
      return data === true
    },
  })
}

/** Suggestions de personnes à suivre (promo + amis communs + populaire). */
export function useSuggestedPeople() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['suggest-people', user?.id],
    enabled: !!user?.id,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('suggest_people', {
        p_limit: 20,
      })
      if (error) throw error
      return data
    },
  })
}

/** Recherche de personnes (trigram + ilike), classée par similarité. */
export function useSearchPeople(q) {
  const { user } = useAuth()
  const term = q.trim()
  return useQuery({
    queryKey: ['search-people', user?.id, term],
    enabled: !!user?.id && term.length >= 1,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('search_people', {
        p_q: term,
        p_limit: 20,
      })
      if (error) throw error
      return data
    },
  })
}
