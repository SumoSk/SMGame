-- The old user_id references auth.users. Simple accounts have their own identity.
alter table public.smgame_visitor_sessions
  add column simple_account_id uuid references public.smgame_simple_accounts(id) on delete set null,
  add column city_visit_id uuid,
  add column city_event_seq integer;

-- Serialize late pagehide requests, retry deliveries and the guest -> member transition.
create function public.smcity_record_activity(
  p_session uuid, p_visitor uuid, p_visit uuid, p_account uuid,
  p_device text, p_seconds integer, p_visible boolean, p_closed boolean,
  p_metrics jsonb, p_seq integer
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  member_name text;
  legacy_id uuid;
begin
  if p_seq is null or p_seq < 1 or p_visit is null then return false; end if;
  if p_account is not null then
    select username, case when legacy_auth_id = id then id end into member_name, legacy_id
      from public.smgame_simple_accounts where id = p_account and disabled is not true;
    if not found then return false; end if;
  end if;
  insert into public.smgame_visitor_sessions as v (
    session_id,visitor_id,city_visit_id,simple_account_id,user_id,display_name,
    device,city,active_seconds,is_visible,closed_at,metrics,city_event_seq
  ) values (
    p_session,p_visitor,p_visit,p_account,legacy_id,
    coalesce(member_name,'ผู้เยี่ยมชม #'||upper(left(p_visitor::text,8))),
    p_device,'phuket',p_seconds,p_visible and not p_closed,case when p_closed then now() end,p_metrics,p_seq
  ) on conflict (session_id) do update set
    simple_account_id=excluded.simple_account_id,user_id=excluded.user_id,display_name=excluded.display_name,
    active_seconds=greatest(v.active_seconds,excluded.active_seconds),
    is_visible=excluded.is_visible,closed_at=excluded.closed_at,
    last_seen_at=greatest(v.last_seen_at,excluded.last_seen_at),
    metrics=excluded.metrics,city_event_seq=excluded.city_event_seq
  where v.visitor_id=excluded.visitor_id and v.city_visit_id=excluded.city_visit_id
    and (v.simple_account_id is null or v.simple_account_id=excluded.simple_account_id)
    and v.closed_at is null and v.city_event_seq < excluded.city_event_seq;
  return found;
end $$;
revoke all on function public.smcity_record_activity(uuid,uuid,uuid,uuid,text,integer,boolean,boolean,jsonb,integer) from public, anon, authenticated;
grant execute on function public.smcity_record_activity(uuid,uuid,uuid,uuid,text,integer,boolean,boolean,jsonb,integer) to service_role;
