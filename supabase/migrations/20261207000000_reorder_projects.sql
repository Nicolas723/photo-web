-- Reordena los proyectos en una sola sentencia: sort_order = posición en la lista.
create function public.reorder_projects(ids uuid[]) returns void
language sql
security definer
set search_path = ''
as $$
  update public.projects p
  set sort_order = o.pos - 1
  from unnest(ids) with ordinality as o(id, pos)
  where p.id = o.id
$$;

revoke all on function public.reorder_projects(uuid[]) from public, anon, authenticated;
grant execute on function public.reorder_projects(uuid[]) to service_role;
