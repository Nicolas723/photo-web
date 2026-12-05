-- Fase 5: galerías privadas para clientes.

-- Las fotos de galería no forman parte del portafolio ni se ven públicamente.
alter table public.photos
  add column kind text not null default 'portfolio' check (kind in ('portfolio', 'gallery'));
-- La política pública referencia kind: anon y authenticated necesitan el permiso de columna.
grant select (kind) on public.photos to anon, authenticated;

drop policy photos_public_read on public.photos;
create policy photos_public_read on public.photos
  for select to anon, authenticated
  using (
    status = 'ready'
    and kind = 'portfolio'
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

create table public.galleries (
  id uuid primary key default gen_random_uuid(),
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{22}$'),
  client_name text not null,
  password_hash text not null,
  expires_at timestamptz,
  published boolean not null default false,
  locale text not null default 'es' check (locale in ('es', 'en')),
  -- { enabled, text, opacity 0.1..0.6, position 'center' | 'bottom-right' | 'tiled' }
  watermark jsonb not null default '{"enabled":false}',
  -- { defaultView, enabledViews }, como en proyectos
  gallery jsonb not null,
  download_formats text[] not null default '{original,full,web}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger galleries_set_updated_at before update on public.galleries
  for each row execute function public.set_updated_at();

create table public.gallery_photos (
  gallery_id uuid not null references public.galleries (id) on delete cascade,
  photo_id uuid not null references public.photos (id) on delete restrict,
  position int not null,
  primary key (gallery_id, photo_id)
);

create table public.gallery_visitors (
  id uuid primary key default gen_random_uuid(),
  gallery_id uuid not null references public.galleries (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now()
);

create table public.gallery_favorites (
  visitor_id uuid not null references public.gallery_visitors (id) on delete cascade,
  photo_id uuid not null references public.photos (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (visitor_id, photo_id)
);

create table public.gallery_events (
  id bigint generated always as identity primary key,
  gallery_id uuid not null references public.galleries (id) on delete cascade,
  kind text not null check (kind in ('access', 'download', 'favorite')),
  visitor_id uuid references public.gallery_visitors (id) on delete set null,
  photo_ids uuid[] not null default '{}',
  format text,
  created_at timestamptz not null default now()
);

create table public.gallery_access_attempts (
  gallery_id uuid not null references public.galleries (id) on delete cascade,
  ip_hash text not null,
  at timestamptz not null default now()
);
create index gallery_access_attempts_lookup on public.gallery_access_attempts (gallery_id, ip_hash, at);

-- RLS: solo el admin autenticado; anon no tiene permisos. El servidor usa service_role.
do $$
declare t text;
begin
  foreach t in array array['galleries', 'gallery_photos', 'gallery_visitors', 'gallery_favorites', 'gallery_events', 'gallery_access_attempts']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t || '_admin_all', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
grant usage, select on sequence public.gallery_events_id_seq to authenticated, service_role;
