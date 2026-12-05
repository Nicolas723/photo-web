-- Reordena las fotos de una galería en una sola sentencia: position = lugar en la lista.
create function public.reorder_gallery_photos(p_gallery uuid, ids uuid[]) returns void
language sql
security definer
set search_path = ''
as $$
  update public.gallery_photos gp
  set position = o.pos - 1
  from unnest(ids) with ordinality as o(id, pos)
  where gp.gallery_id = p_gallery and gp.photo_id = o.id
$$;

revoke all on function public.reorder_gallery_photos(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.reorder_gallery_photos(uuid, uuid[]) to service_role;
