-- Accounts: one profile for each person, with a user or admin role and a pause
-- switch. Admins manage accounts only. Nothing here lets an admin open another
-- person's projects, designs or files.

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 80),
  role text not null default 'user' check (role in ('user', 'admin')),
  paused boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
-- People can read their own profile and change their own name, nothing else.
grant select on public.profiles to authenticated;
grant update (name) on public.profiles to authenticated;
grant all on public.profiles to service_role;
create policy own on public.profiles for select to authenticated using (user_id = (select auth.uid()));
create policy rename on public.profiles for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Every new account starts as a normal user. The role sent by a browser is ignored.
create function public.add_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id, name) values (new.id, left(btrim(coalesce(new.raw_user_meta_data ->> 'name', '')), 80)) on conflict do nothing;
  return new;
end $$;
create trigger add_profile after insert on auth.users for each row execute function public.add_profile();
insert into public.profiles (user_id, name, created_at) select id, left(btrim(coalesce(raw_user_meta_data ->> 'name', '')), 80), created_at from auth.users on conflict do nothing;

create function public.is_active() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where user_id = auth.uid() and not paused);
$$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where user_id = auth.uid() and not paused and role = 'admin');
$$;

-- A paused person keeps their data but cannot reach any of it.
create or replace function public.project_role(p_project uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is null or not public.is_active() then null
    when exists (select 1 from public.projects where id = p_project and owner_id = auth.uid()) then 'owner'
    else (select role from public.project_members where project_id = p_project and email = lower(auth.jwt() ->> 'email'))
  end;
$$;
create policy active on public.projects as restrictive for all to authenticated using ((select public.is_active())) with check ((select public.is_active()));
create policy active on public.comments as restrictive for all to authenticated using ((select public.is_active())) with check ((select public.is_active()));

create or replace function public.create_project(p_name text, p_brief jsonb, p_site jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if auth.uid() is null then raise exception 'Please log in.' using errcode = '42501'; end if;
  if not public.is_active() then raise exception 'This account is paused.' using errcode = '42501'; end if;
  if (select count(*) from public.projects where owner_id = auth.uid()) >= 200 then
    raise exception 'You have reached the limit of 200 projects.' using errcode = 'P0429';
  end if;
  insert into public.projects (owner_id, name, brief, site) values (auth.uid(), p_name, p_brief, p_site) returning id into new_id;
  insert into public.audit_events (project_id, action) values (new_id, 'project.created');
  return new_id;
end $$;
create or replace function public.use_ai_call(p_limit integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if auth.uid() is null or not public.is_active() then return false; end if;
  insert into public.ai_usage (user_id, day, calls) values (auth.uid(), current_date, 1)
    on conflict (user_id, day) do update set calls = public.ai_usage.calls + 1 returning calls into n;
  return n <= p_limit;
end $$;

-- Admin functions ----------------------------------------------------------
create function public.admin_people(p_search text default '', p_offset integer default 0)
returns table (user_id uuid, email text, name text, role text, paused boolean, confirmed boolean, joined_at timestamptz, last_seen timestamptz, projects bigint, ai_calls bigint, total bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'Only an admin can do this.' using errcode = '42501'; end if;
  return query
    select u.id, u.email::text, p.name, p.role, p.paused, u.email_confirmed_at is not null, u.created_at, u.last_sign_in_at,
      (select count(*) from public.projects x where x.owner_id = u.id),
      (select coalesce(sum(a.calls), 0)::bigint from public.ai_usage a where a.user_id = u.id and a.day > current_date - 30),
      count(*) over ()
    from auth.users u join public.profiles p on p.user_id = u.id
    where coalesce(p_search, '') = '' or position(lower(p_search) in lower(u.email::text || ' ' || p.name)) > 0
    order by u.created_at desc, u.id limit 50 offset greatest(coalesce(p_offset, 0), 0);
end $$;

create function public.admin_set_person(p_user uuid, p_role text default null, p_paused boolean default null) returns void
language plpgsql security definer set search_path = '' as $$
declare cur public.profiles;
begin
  if not public.is_admin() then raise exception 'Only an admin can do this.' using errcode = '42501'; end if;
  -- One change at a time, so two admins cannot remove each other together.
  perform pg_advisory_xact_lock(hashtext('architectstudio.admins'));
  if not public.is_admin() then raise exception 'Only an admin can do this.' using errcode = '42501'; end if;
  select * into cur from public.profiles where user_id = p_user for update;
  if cur.user_id is null then raise exception 'That person could not be found.' using errcode = 'P0404'; end if;
  if p_role is not null and p_role not in ('user', 'admin') then raise exception 'That role does not exist.' using errcode = '22023'; end if;
  if p_user = auth.uid() and coalesce(p_paused, false) then raise exception 'You cannot pause your own account.' using errcode = 'P0403'; end if;
  if cur.role = 'admin' and not cur.paused and (coalesce(p_role, 'admin') <> 'admin' or coalesce(p_paused, false))
    and not exists (select 1 from public.profiles where role = 'admin' and not paused and user_id <> p_user) then
    raise exception 'There must always be one admin. Make someone else an admin first.' using errcode = 'P0403';
  end if;
  if p_role = 'admin' and not exists (select 1 from auth.users where id = p_user and email_confirmed_at is not null) then
    raise exception 'They must confirm their email before they can be an admin.' using errcode = 'P0403';
  end if;
  update public.profiles set role = coalesce(p_role, role), paused = coalesce(p_paused, paused) where user_id = p_user;
  insert into public.audit_events (action, detail) values ('admin.person_changed', jsonb_build_object('user', p_user, 'role', p_role, 'paused', p_paused));
end $$;

-- Makes the first admin. Only the project's secret key can call it, never a browser.
create function public.make_admin(p_email text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  select id into who from auth.users where lower(email) = lower(btrim(p_email)) and email_confirmed_at is not null;
  if who is null then return false; end if;
  insert into public.profiles (user_id, role) values (who, 'admin') on conflict (user_id) do update set role = 'admin', paused = false;
  insert into public.audit_events (actor_id, action, detail) values (null, 'admin.first_set', jsonb_build_object('user', who));
  return true;
end $$;

revoke execute on function public.add_profile, public.is_active, public.is_admin, public.admin_people, public.admin_set_person, public.make_admin from public, anon, authenticated;
grant execute on function public.is_active, public.is_admin, public.admin_people, public.admin_set_person to authenticated;
grant execute on function public.is_active, public.is_admin, public.make_admin to service_role;
