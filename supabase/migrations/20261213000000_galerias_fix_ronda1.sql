-- Huella de la marca de agua con la que se generó cada previsualización (persistente: detecta las desactualizadas).
alter table public.gallery_photos add column preview_wm text;

-- Borrado atómico de las fotos de una galería: desenlaza todas y borra las filas `gallery` que nada más
-- referencia (otras galerías, proyectos, portadas, inicio/sobre mí publicados o en borrador).
-- Devuelve lo necesario para borrar sus objetos en R2.
create function public.delete_gallery_photos(p_gallery uuid)
returns table (out_id uuid, out_key text, out_kind text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  ids uuid[];
  settings_text text;
begin
  select coalesce(array_agg(gp.photo_id), '{}') into ids from public.gallery_photos gp where gp.gallery_id = p_gallery;
  delete from public.gallery_photos gp where gp.gallery_id = p_gallery;
  if cardinality(ids) = 0 then return; end if;
  select coalesce(s.home::text, '') || coalesce(s.about::text, '') || coalesce(s.home_draft::text, '') || coalesce(s.about_draft::text, '')
    into settings_text from public.site_settings s where s.id = 1;
  settings_text := coalesce(settings_text, '');
  return query
    delete from public.photos p
    where p.id = any (ids)
      and p.kind = 'gallery'
      and not exists (select 1 from public.gallery_photos g2 where g2.photo_id = p.id)
      and not exists (select 1 from public.project_photos pp where pp.photo_id = p.id)
      and not exists (select 1 from public.projects pr where pr.cover_photo_id = p.id)
      and position(p.id::text in settings_text) = 0
    returning p.id, p.original_key, p.kind;
end
$$;
revoke all on function public.delete_gallery_photos(uuid) from public, anon, authenticated;
grant execute on function public.delete_gallery_photos(uuid) to service_role;

-- Favoritas por persona y fotos distintas en total, agregadas en la base (sin el tope de 1000 filas).
create function public.gallery_favorite_counts(p_gallery uuid)
returns table (out_name text, out_count bigint, out_union bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select v.name, count(*)::bigint,
    (select count(distinct f2.photo_id) from public.gallery_favorites f2
       join public.gallery_visitors v2 on v2.id = f2.visitor_id where v2.gallery_id = p_gallery)::bigint
  from public.gallery_visitors v
  join public.gallery_favorites f on f.visitor_id = v.id
  where v.gallery_id = p_gallery
  group by v.id, v.name
  order by 2 desc, v.name
$$;
revoke all on function public.gallery_favorite_counts(uuid) from public, anon, authenticated;
grant execute on function public.gallery_favorite_counts(uuid) to service_role;
