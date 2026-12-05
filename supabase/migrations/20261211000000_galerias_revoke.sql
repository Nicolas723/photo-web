-- Las tablas de galerías no deben ser accesibles para anon bajo ningún concepto
-- (los privilegios por defecto de Supabase podrían haberlos concedido).
revoke all on table public.galleries, public.gallery_photos, public.gallery_visitors, public.gallery_favorites, public.gallery_events, public.gallery_access_attempts from anon;
revoke all on sequence public.gallery_events_id_seq from anon;
