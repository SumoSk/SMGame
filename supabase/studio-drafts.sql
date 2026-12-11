-- Applied to SUMOWEB 2026-12-11; append-only draft revisions.
create table public.smgame_asset_studio_revisions (
 id uuid primary key default gen_random_uuid(),
 asset_key text not null check (asset_key ~ '^[a-z][a-z0-9_]{1,79}$'),
 source_revision text not null check (source_revision ~ '^[0-9a-f]{40}$'),
 model jsonb not null check (jsonb_typeof(model) = 'object' and octet_length(model::text) <= 2000000 and model->>'assetKey'=asset_key and model->>'sourceRevision'=source_revision),
 created_at timestamptz not null default now()
);
alter table public.smgame_asset_studio_revisions enable row level security;
revoke all on public.smgame_asset_studio_revisions from public, anon, authenticated, service_role;
grant select, insert on public.smgame_asset_studio_revisions to service_role;
create index smgame_studio_asset_time on public.smgame_asset_studio_revisions(asset_key,created_at desc,id desc);
