-- Barrido de subidas abandonadas en una sola transacción. gallery_photos.photo_id es
-- `on delete restrict`: un DELETE directo sobre photos fallaba (23503) si una pending vieja
-- estaba enlazada a una galería. Aquí se quitan primero los enlaces y luego las fotos.
create function public.sweep_abandoned_uploads(cutoff timestamptz, max_rows int)
returns table (id uuid, original_key text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with victims as (
    select p.id from public.photos p
    where p.status = 'pending' and p.created_at < cutoff
    order by p.created_at
    limit max_rows
    for update skip locked
  ),
  gp as (delete from public.gallery_photos g where g.photo_id in (select v.id from victims v)),
  pp as (delete from public.project_photos x where x.photo_id in (select v.id from victims v))
  delete from public.photos ph
  where ph.id in (select v.id from victims v) and ph.status = 'pending'
  returning ph.id, ph.original_key;
end
$$;

revoke all on function public.sweep_abandoned_uploads(timestamptz, int) from public, anon, authenticated;
grant execute on function public.sweep_abandoned_uploads(timestamptz, int) to service_role;
