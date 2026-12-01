-- Feed « Pour toi » (phase 1).
--
-- 1) Candidats (14 derniers jours) issus de 6 sources : abonnements, promo,
--    matières, amis d'amis, goûts proches (co-likes), découverte.
-- 2) score = affinité × qualité × fraîcheur  (qualité ≥ 1 → jamais 0).
-- 3) Remise en ordre : pas plus de 2 posts d'affilée du même auteur,
--    1 place sur 8 réservée à la découverte, ta publication < 1 h en tête.
--
-- Exécutée avec les droits de l'appelant (security invoker) : les règles RLS
-- s'appliquent, et un post lié à un cours que l'on ne peut pas voir est exclu.

create or replace function public.feed_for_you(p_limit integer default 150)
returns table (post_id uuid, score real, source text, reason text)
language plpgsql
stable
security invoker
set search_path = public
as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  v_lim int := least(greatest(coalesce(p_limit, 150), 1), 300);
  main_ids uuid[]; main_auth uuid[]; main_score real[]; main_src text[]; main_rsn text[];
  disc_ids uuid[]; disc_auth uuid[]; disc_score real[]; disc_src text[]; disc_rsn text[];
  used boolean[];
  last1 uuid; last2 uuid;
  pos int := 0; di int := 1; i int; pick int;
  n_main int; n_disc int;
begin
  if me is null then return; end if;

  -- Tout le classement est calculé en une requête, puis réparti en deux
  -- files (principale / découverte) triées par score.
  with
  my_follows as (
    select following_id as uid from follows where follower_id = me
  ),
  my_followers as (
    select follower_id as uid from follows where following_id = me
  ),
  my_promo as (
    select promo from profiles where id = me
  ),
  -- Auteurs suivis par au moins 2 personnes que je suis (amis d'amis).
  fof as (
    select f.following_id as uid, count(*)::int as n
    from follows f
    where f.follower_id in (select uid from my_follows)
      and f.following_id <> me
      and f.following_id not in (select uid from my_follows)
    group by f.following_id
    having count(*) >= 2
  ),
  -- Affinité par matière, à partir de ce que je fais déjà.
  subj_raw as (
    select c.subject_id, 3.0 as w from collections c
      where c.owner_id = me and c.subject_id is not null
    union all
    select c.subject_id, 2.0 from collection_members m
      join collections c on c.id = m.collection_id
      where m.user_id = me and c.subject_id is not null
    union all
    select c.subject_id, 2.0 from collection_stars s
      join collections c on c.id = s.collection_id
      where s.user_id = me and c.subject_id is not null
    union all
    select c.subject_id, 1.0 from (
        select distinct r.collection_id
        from resource_seen rs join resources r on r.id = rs.resource_id
        where rs.user_id = me
      ) seen
      join collections c on c.id = seen.collection_id
      where c.subject_id is not null
  ),
  subj as (
    select subject_id, sum(w) as w from subj_raw group by subject_id
  ),
  subj_norm as (
    select s.subject_id, s.w / nullif(max(s.w) over (), 0) as aff, sj.name
    from subj s join subjects sj on sj.id = s.subject_id
  ),
  -- Goûts proches : gens qui ont liké au moins un même post que moi.
  co_likers as (
    select l2.user_id as uid, count(*)::int as shared
    from likes l1
    join likes l2 on l2.post_id = l1.post_id and l2.user_id <> me
    where l1.user_id = me
    group by l2.user_id
  ),
  colike_posts as (
    select l.post_id as pid, sum(c.shared)::numeric as w
    from likes l join co_likers c on c.uid = l.user_id
    where not exists (select 1 from likes x where x.post_id = l.post_id and x.user_id = me)
    group by l.post_id
  ),
  -- Mes interactions récentes avec chaque auteur (likes + commentaires).
  my_inter as (
    select p.author_id as uid, count(*)::int as n from (
      select post_id from likes where user_id = me and created_at > now() - interval '30 days'
      union all
      select post_id from comments where author_id = me and created_at > now() - interval '30 days'
    ) x join posts p on p.id = x.post_id
    group by p.author_id
  ),
  cand as (
    select p.id, p.author_id, p.created_at, p.like_count, p.comment_count,
           p.collection_id, p.youtube_id,
           pr.is_verified, pr.promo as author_promo,
           c.subject_id, c.is_featured,
           (select count(*) from collection_stars s where s.collection_id = p.collection_id) as stars
    from posts p
    join profiles pr on pr.id = p.author_id
    left join collections c on c.id = p.collection_id
    where p.created_at > now() - interval '14 days'
      and not coalesce(pr.is_banned, false)
      and (p.collection_id is null or can_view_collection(p.collection_id))
  ),
  scored as (
    select
      c.id, c.author_id, c.created_at,
      (c.author_id = me) as is_own,
      c.like_count + c.comment_count as engagement,
      case when c.author_id in (select uid from my_follows)
           then 3.0 + case when c.author_id in (select uid from my_followers) then 1.0 else 0 end
           else 0 end as s_follow,
      case when c.author_id <> me and c.author_promo is not null
                and c.author_promo = (select promo from my_promo)
           then 2.0 else 0 end as s_promo,
      coalesce(1.5 * sn.aff, 0) as s_subject,
      sn.name as subject_name,
      case when f.uid is not null then 1.0 else 0 end as s_fof,
      coalesce(f.n, 0) as fof_n,
      case when cp.w is not null then 1.2 * least(1.0, cp.w / 3.0) else 0 end as s_colike,
      coalesce(0.5 * ln(1 + mi.n), 0) as s_inter,
      ( 1.0
        + 0.5 * ln(1 + c.like_count)
        + 0.8 * ln(1 + c.comment_count)
        + 0.6 * ln(1 + c.stars)
        + case when c.collection_id is not null or c.youtube_id is not null then 0.2 else 0 end
        + case when c.is_verified then 0.1 else 0 end
        + case when c.is_featured then 0.3 else 0 end
      ) as quality,
      1.0 / power(extract(epoch from (now() - c.created_at)) / 3600.0 + 2, 1.2) as fresh
    from cand c
    left join subj_norm sn on sn.subject_id = c.subject_id
    left join fof f on f.uid = c.author_id
    left join colike_posts cp on cp.pid = c.id
    left join my_inter mi on mi.uid = c.author_id
  ),
  ranked as (
    select s.*,
      -- Source principale = plus forte contribution (abonnement prioritaire).
      case
        when s.is_own then 'own'
        when s.s_follow > 0 then 'following'
        when greatest(s.s_promo, s.s_subject, s.s_fof, s.s_colike) = 0 then 'discover'
        when s.s_promo >= greatest(s.s_subject, s.s_fof, s.s_colike) then 'promo'
        when s.s_subject >= greatest(s.s_fof, s.s_colike) then 'subject'
        when s.s_colike >= s.s_fof then 'colike'
        else 'fof'
      end as src,
      ( case when s.is_own then 3.0
             else s.s_follow + s.s_promo + s.s_subject + s.s_fof + s.s_colike + s.s_inter end
      ) as affinity
    from scored s
  ),
  final as (
    select r.id, r.author_id, r.src,
      case r.src
        when 'promo' then 'De ta promo'
        when 'subject' then 'Cours de ' || r.subject_name
        when 'fof' then 'Suivi par ' || r.fof_n || ' personnes que tu suis'
        when 'colike' then 'Aimé par des gens qui ont les mêmes goûts que toi'
        when 'discover' then
          case when r.engagement >= 3 then 'Populaire en ce moment' else 'À découvrir' end
        else null
      end as rsn,
      ( case when r.src = 'discover' then 0.5 else r.affinity end
        * r.quality * r.fresh
        -- Ta publication de moins d'1 h passe devant tout.
        + case when r.is_own and r.created_at > now() - interval '1 hour' then 1000 else 0 end
      )::real as sc
    from ranked r
  )
  select
    array_agg(id order by sc desc) filter (where src <> 'discover'),
    array_agg(author_id order by sc desc) filter (where src <> 'discover'),
    array_agg(sc order by sc desc) filter (where src <> 'discover'),
    array_agg(src order by sc desc) filter (where src <> 'discover'),
    array_agg(rsn order by sc desc) filter (where src <> 'discover'),
    array_agg(id order by sc desc) filter (where src = 'discover'),
    array_agg(author_id order by sc desc) filter (where src = 'discover'),
    array_agg(sc order by sc desc) filter (where src = 'discover'),
    array_agg(src order by sc desc) filter (where src = 'discover'),
    array_agg(rsn order by sc desc) filter (where src = 'discover')
  into main_ids, main_auth, main_score, main_src, main_rsn,
       disc_ids, disc_auth, disc_score, disc_src, disc_rsn
  from final;

  n_main := coalesce(array_length(main_ids, 1), 0);
  n_disc := coalesce(array_length(disc_ids, 1), 0);
  used := array_fill(false, array[greatest(n_main, 1)]);

  while pos < v_lim and (di <= n_disc or pos < n_main + n_disc) loop
    pos := pos + 1;

    -- 1 place sur 8 : découverte (ou si la file principale est vide).
    if di <= n_disc and (pos % 8 = 0 or not (false = any(used[1:n_main]))) then
      post_id := disc_ids[di]; score := disc_score[di];
      source := disc_src[di]; reason := disc_rsn[di];
      last2 := last1; last1 := disc_auth[di];
      di := di + 1;
      return next;
      continue;
    end if;

    exit when n_main = 0 or not (false = any(used[1:n_main]));

    -- Meilleur post restant qui ne ferait pas 3 fois de suite le même auteur.
    pick := null;
    for i in 1..n_main loop
      if not used[i] and not (main_auth[i] = last1 and main_auth[i] = last2) then
        pick := i; exit;
      end if;
    end loop;
    if pick is null then
      for i in 1..n_main loop
        if not used[i] then pick := i; exit; end if;
      end loop;
    end if;

    used[pick] := true;
    post_id := main_ids[pick]; score := main_score[pick];
    source := main_src[pick]; reason := main_rsn[pick];
    last2 := last1; last1 := main_auth[pick];
    return next;
  end loop;
end;
$$;

revoke execute on function public.feed_for_you(integer) from public, anon;
grant execute on function public.feed_for_you(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Onglet « Abonnements » : chronologique strict (gens suivis + soi).
-- Ancienne signature conservée via le paramètre par défaut : les clients
-- déjà déployés (sans p_following_only) gardent le comportement d'avant.
-- ---------------------------------------------------------------------------
drop function if exists public.feed_chrono(timestamptz, integer);

create function public.feed_chrono(
  p_before timestamptz,
  p_limit integer default 15,
  p_following_only boolean default false
)
returns table (post_id uuid, created_at timestamptz)
language sql
stable
security invoker
set search_path = public
as $$
  with me as (select auth.uid() as uid),
  fc as (select count(*) c from follows where follower_id = (select uid from me))
  select p.id, p.created_at
  from posts p
  where p.created_at < p_before
    and (
      p.author_id = (select uid from me)
      or p.author_id in (select following_id from follows where follower_id = (select uid from me))
      -- Sans abonnement, l'ancien fil montrait tout le monde (hors onglet Abonnements).
      or (not p_following_only and (select c from fc) = 0)
    )
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(p_limit, 15), 1), 50);
$$;

revoke execute on function public.feed_chrono(timestamptz, integer, boolean) from public, anon;
grant execute on function public.feed_chrono(timestamptz, integer, boolean) to authenticated;
