-- Draft workspace only. No game production model table. Apply after review.
create table if not exists public.smgame_asset_studio_revisions (
 id uuid primary key default gen_random_uuid(),
 asset_key text not null check (asset_key ~ '^[a-z][a-z0-9_]{1,79}$'),
 source_revision text not null check (source_revision ~ '^[0-9a-f]{40}
 created_at timestamptz not null default now()
);
alter table public.smgame_asset_studio_revisions enable row level security;
revoke all on public.smgame_asset_studio_revisions from public, anon, authenticated;
revoke all on public.smgame_asset_studio_revisions from service_role;
grant select, insert on public.smgame_asset_studio_revisions to service_role;
create index if not exists smgame_studio_asset_time on public.smgame_asset_studio_revisions(asset_key,created_at desc);
),
 model jsonb not null check (jsonb_typeof(model) = 'object' and octet_length(model::text) <= 2000000),
 created_at timestamptz not null default now()
);
alter table public.smgame_asset_studio_revisions enable row level security;
revoke all on public.smgame_asset_studio_revisions from anon, authenticated;
grant select, insert on public.smgame_asset_studio_revisions to service_role;
create index if not exists smgame_studio_asset_time on public.smgame_asset_studio_revisions(asset_key,created_at desc);
