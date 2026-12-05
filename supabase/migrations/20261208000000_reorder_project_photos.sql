-- Reordena las fotos de un proyecto en una sola sentencia: position = lugar en la lista.
create function public.reorder_project_photos(p_project uuid, ids uuid[]) returns void
language sql
security definer
set search_path = ''
as $$
  update public.project_photos pp
  set position = o.pos - 1
  from unnest(ids) with ordinality as o(id, pos)
  where pp.project_id = p_project and pp.photo_id = o.id
$$;

revoke all on function public.reorder_project_photos(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.reorder_project_photos(uuid, uuid[]) to service_role;
