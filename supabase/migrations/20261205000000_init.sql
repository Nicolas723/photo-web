-- Esquema inicial: fotos, proyectos, ajustes del sitio y administradores, con RLS.

create type public.photo_status as enum ('pending', 'processing', 'ready', 'error');

create table public.admins (
  user_id uuid primary key references auth.users on delete cascade
);

-- security definer: lee admins sin depender de las políticas de esa tabla (evita recursión).
create function public.is_admin() returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  original_key text not null,
  original_name text not null,
  mime text not null,
  bytes bigint not null check (bytes > 0 and bytes <= 104857600),
  width int,
  height int,
  blur_data_url text,
  exif jsonb,
  has_full_jpg boolean not null default false,
  status public.photo_status not null default 'pending',
  error text,
  created_at timestamptz default now(),
  processed_at timestamptz
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title jsonb not null,
  category text not null check (category in ('eventos', 'arquitectura', 'inspiracion')),
  tags text[] not null default '{}',
  scene text not null check (scene in ('grafito', 'papel')),
  cover_photo_id uuid references public.photos on delete set null,
  summary jsonb not null,
  description jsonb not null,
  location text not null default '',
  year int not null,
  credits jsonb not null default '[]',
  gallery jsonb not null,
  featured boolean not null default false,
  sort_order int not null default 0,
  published boolean not null default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table public.project_photos (
  project_id uuid references public.projects on delete cascade,
  photo_id uuid references public.photos on delete restrict,
  position int not null,
  alt jsonb not null,
  primary key (project_id, photo_id)
);

create index project_photos_photo_id_idx on public.project_photos (photo_id);
create index projects_cover_photo_id_idx on public.projects (cover_photo_id);

-- Una sola fila. Las columnas *_draft las usa la Fase 4; el público nunca las lee.
create table public.site_settings (
  id int primary key default 1 check (id = 1),
  settings jsonb not null,
  theme jsonb not null default '{}',
  home jsonb not null default '[]',
  about jsonb not null,
  contact jsonb not null,
  gallery_photo_limit int not null default 50,
  theme_draft jsonb,
  home_draft jsonb,
  about_draft jsonb,
  contact_draft jsonb,
  updated_at timestamptz default now()
);

insert into public.site_settings (id, settings, home, about, contact)
values (1, '{"siteName": "Corte", "enabledLocales": ["es"]}', '[]', '{}', '{}');

create function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end
$$;

create trigger projects_set_updated_at before update on public.projects
  for each row execute function public.set_updated_at();
create trigger site_settings_set_updated_at before update on public.site_settings
  for each row execute function public.set_updated_at();

-- Vista pública: solo columnas publicadas (sin borradores). Corre con permisos del dueño.
create view public.public_site_settings with (security_invoker = false) as
  select settings, theme, home, about, contact from public.site_settings;

-- Privilegios: RLS hace el filtrado.
grant select on public.projects, public.project_photos, public.photos, public.site_settings to anon;
grant select, insert, update, delete on public.projects, public.project_photos, public.photos,
  public.site_settings, public.admins to authenticated;
grant select on public.public_site_settings to anon, authenticated;

alter table public.admins enable row level security;
alter table public.photos enable row level security;
alter table public.projects enable row level security;
alter table public.project_photos enable row level security;
alter table public.site_settings enable row level security;

-- Sin ciclos: projects no consulta otras tablas; project_photos consulta projects;
-- photos consulta project_photos y projects.
create policy projects_public_read on public.projects
  for select to anon, authenticated using (published);
create policy projects_admin_all on public.projects
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy project_photos_public_read on public.project_photos
  for select to anon, authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.published));
create policy project_photos_admin_all on public.project_photos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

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
    )
  );
create policy photos_admin_all on public.photos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy site_settings_admin_all on public.site_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admins_admin_all on public.admins
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
