-- Profile: contact details, preferences, a private picture and account deletion.
-- Additive only. Nothing is dropped or rewritten.
--
-- How role and paused stay safe: the table grant below lists the columns a person
-- may update, one by one. role and paused are not on the list, so the database
-- refuses any update that names them, whatever the row policy says. Only the
-- admin functions and the project's secret key can change them. profession is a
-- plain label. No policy or function reads it, so it grants nothing.

alter table public.profiles
  add column profession text not null default 'homeowner' check (profession in ('homeowner', 'architect', 'engineer', 'technologist', 'developer', 'contractor', 'other')),
  add column company text not null default '' check (char_length(company) <= 120),
  add column phone text not null default '' check (char_length(phone) <= 40),
  add column phone_alt text not null default '' check (char_length(phone_alt) <= 40),
  add column country text not null default '' check (country ~ '^([A-Z]{2})?$'),
  add column address_line text not null default '' check (char_length(address_line) <= 120),
  add column city text not null default '' check (char_length(city) <= 120),
  add column region text not null default '' check (char_length(region) <= 120),
  add column postal_code text not null default '' check (char_length(postal_code) <= 120),
  add column units text not null default 'auto' check (units in ('auto', 'metric', 'imperial')),
  add column currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  -- Always inside the person's own folder of the avatars bucket.
  add column avatar_path text check (avatar_path is null or (char_length(avatar_path) <= 200 and avatar_path like user_id::text || '/%'));

-- The grant from the accounts migration covered name only. The existing row policy
-- (own row only) still applies to every one of these columns.
grant update (profession, company, phone, phone_alt, country, address_line, city, region, postal_code, units, currency, avatar_path) on public.profiles to authenticated;

-- Profile pictures: private, 4 MB, three image types, one folder for each person.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 4194304, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;
create policy "read own avatar" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "add own avatar" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_active()));
create policy "remove own avatar" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Deleting an account ------------------------------------------------------
-- Returns the reason an account cannot be deleted now, or null when it can.
create function public.my_account_deletion_block() returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please log in.' using errcode = '42501'; end if;
  if exists (select 1 from public.profiles where user_id = auth.uid() and role = 'admin')
    and not exists (select 1 from public.profiles where role = 'admin' and not paused and user_id <> auth.uid()) then
    return 'You are the only admin. Make someone else an admin before you delete this account.';
  end if;
  return null;
end $$;

-- Deletes the caller. Their projects, designs, revisions, comments, file records and
-- profile go with them, because every one of those tables points at the account
-- with "on delete cascade". Stored files are removed by the app first, through the
-- storage API, because the database cannot remove stored objects itself.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare why text;
begin
  if auth.uid() is null then raise exception 'Please log in.' using errcode = '42501'; end if;
  -- One change at a time, the same lock that admin_set_person uses.
  perform pg_advisory_xact_lock(hashtext('architectstudio.admins'));
  why := public.my_account_deletion_block();
  if why is not null then raise exception '%', why using errcode = 'P0403'; end if;
  insert into public.audit_events (actor_id, action, detail) values (null, 'account.deleted', jsonb_build_object('user', auth.uid()));
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on function public.my_account_deletion_block, public.delete_my_account from public, anon, authenticated;
grant execute on function public.my_account_deletion_block, public.delete_my_account to authenticated;
