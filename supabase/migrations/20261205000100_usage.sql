-- Límite de uso para no salir de la capa gratuita de R2.

-- Original + todos sus derivados, calculado al procesar.
alter table public.photos add column stored_bytes bigint not null default 0;

-- Límites configurables (los privilegios de tabla ya cubren las columnas nuevas).
-- La vista public_site_settings no se toca: estas columnas no se exponen.
alter table public.site_settings
  add column storage_limit_bytes bigint not null default 9663676416,
  add column write_ops_limit int not null default 900000;

-- Contadores aproximados del mes (UTC), solo admin.
create table public.storage_usage_monthly (
  month date primary key,
  write_ops int not null default 0,
  read_ops int not null default 0
);
alter table public.storage_usage_monthly enable row level security;
create policy storage_usage_monthly_admin_all on public.storage_usage_monthly
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.storage_usage_monthly to authenticated;
grant all on public.storage_usage_monthly to service_role;

-- Bytes usados: lo procesado por su tamaño real, el resto por el declarado.
create function public.storage_used_bytes() returns bigint
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    sum(case when p.stored_bytes > 0 then p.stored_bytes else p.bytes end),
    0
  )::bigint
  from public.photos p;
$$;
revoke execute on function public.storage_used_bytes() from public, anon, authenticated;
grant execute on function public.storage_used_bytes() to service_role;

-- Incremento atómico (supabase-js no puede hacerlo): upsert de la fila del mes UTC.
create function public.record_write_ops(n int) returns void
language sql volatile security definer set search_path = ''
as $$
  insert into public.storage_usage_monthly as u (month, write_ops)
  values (date_trunc('month', now() at time zone 'utc')::date, n)
  on conflict (month) do update set write_ops = u.write_ops + excluded.write_ops;
$$;
revoke execute on function public.record_write_ops(int) from public, anon, authenticated;
grant execute on function public.record_write_ops(int) to service_role;
