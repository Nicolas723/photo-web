-- Cada intento tiene id para poder retirar el propio al acertar (límite insert-first).
alter table public.gallery_access_attempts add column id bigint generated always as identity primary key;
grant usage, select on sequence public.gallery_access_attempts_id_seq to service_role;
revoke all on sequence public.gallery_access_attempts_id_seq from anon;
