-- Correcciones de la revisión final de la Fase 3.

-- 1. Fotos referenciadas desde el inicio y el about publicados.
-- Las secciones del inicio y about.portrait guardan { photoId, alt } dentro del JSON de
-- site_settings. Solo se leen las columnas publicadas (home, about), nunca las *_draft.
-- security definer: anon no puede leer site_settings (solo la vista pública).
-- Los valores que no son UUID válidos se ignoran (sin error de conversión).
create function public.published_settings_photo_ids() returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select distinct refs.v::uuid
  from public.site_settings s
  cross join lateral (
    select jsonb_path_query(s.home, 'lax $.**.photoId') #>> '{}' as v
    union all
    select jsonb_path_query(s.about, 'lax $.**.photoId') #>> '{}' as v
  ) refs
  where refs.v ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
$$;
-- La política se evalúa con el rol de quien consulta (anon incluido).
revoke execute on function public.published_settings_photo_ids() from public;
grant execute on function public.published_settings_photo_ids() to anon, authenticated, service_role;

drop policy photos_public_read on public.photos;
create policy photos_public_read on public.photos
  for select to anon, authenticated
  using (
    status = 'ready'
    and (
      exists (
        select 1 from public.project_photos pp
        join public.projects p on p.id = pp.project_id
        where pp.photo_id = photos.id and p.published
      )
      or exists (
        select 1 from public.projects p where p.cover_photo_id = photos.id and p.published
      )
      or id in (select public.published_settings_photo_ids())
    )
  );

-- 2. Reintento de filas atascadas en 'processing' (timeout, falta de memoria, redeploy).
-- Los privilegios de tabla existentes ya cubren la columna nueva.
alter table public.photos add column processing_started_at timestamptz;

-- 9. Higiene de privilegios: anon y authenticated no necesitan estos.
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
