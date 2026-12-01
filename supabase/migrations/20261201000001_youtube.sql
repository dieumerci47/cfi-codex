-- Vidéos YouTube : on ne stocke que l'identifiant (11 caractères), jamais le
-- fichier. La lecture passe par le lecteur officiel YouTube (vues comptées
-- par YouTube).

-- ---------------------------------------------------------------------------
-- Extraction d'un identifiant depuis un texte (watch?v=, youtu.be/, shorts/,
-- embed/, live/). Même règle que src/lib/youtube.js.
-- ---------------------------------------------------------------------------
create or replace function public.extract_youtube_id(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select substring(
    p_text from
    '(?:youtube\.com/(?:watch\?(?:[^\s#]*&)?v=|shorts/|embed/|live/)|youtu\.be/)([A-Za-z0-9_-]{11})'
  );
$$;

revoke execute on function public.extract_youtube_id(text) from public, anon;
grant execute on function public.extract_youtube_id(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Ressources de cours : nouveau type « youtube ».
-- ---------------------------------------------------------------------------
alter table public.resources add column if not exists youtube_id text;

alter table public.resources drop constraint if exists resources_kind_check;
alter table public.resources add constraint resources_kind_check
  check (kind in ('folder', 'file', 'note', 'youtube'));

alter table public.resources drop constraint if exists resources_youtube_id_check;
alter table public.resources add constraint resources_youtube_id_check
  check (
    (kind = 'youtube') = (youtube_id is not null)
    and (youtube_id is null or youtube_id ~ '^[A-Za-z0-9_-]{11}$')
  );

-- Grants par colonne (durcissement du 2026-11-29) : la colonne doit être
-- explicitement autorisée en écriture. Pas d'update : on remplace la vidéo
-- en supprimant la ressource.
grant insert (youtube_id) on public.resources to authenticated;

-- ---------------------------------------------------------------------------
-- Publications : vidéo déduite du texte par la base, jamais écrite par le
-- client (pas de grant) → impossible d'y glisser autre chose qu'un id valide.
-- ---------------------------------------------------------------------------
alter table public.posts add column if not exists youtube_id text;

alter table public.posts drop constraint if exists posts_youtube_id_check;
alter table public.posts add constraint posts_youtube_id_check
  check (youtube_id is null or youtube_id ~ '^[A-Za-z0-9_-]{11}$');

create or replace function public.set_post_youtube_id()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.youtube_id := public.extract_youtube_id(new.body);
  return new;
end;
$$;

revoke execute on function public.set_post_youtube_id() from public, anon, authenticated;

drop trigger if exists trg_post_youtube_id on public.posts;
create trigger trg_post_youtube_id
  before insert or update of body on public.posts
  for each row execute function public.set_post_youtube_id();

-- Publications existantes qui contiennent déjà un lien.
update public.posts
set youtube_id = public.extract_youtube_id(body)
where body ~ '(youtube\.com|youtu\.be)/';
