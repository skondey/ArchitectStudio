-- ArchitectStudio core schema: private projects, saved drafts with undo,
-- immutable revisions, comments, files and professional reviews.
-- Every table has row level security. Writes that need checks go through
-- functions, so the rules hold even when someone calls the API directly.

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  status text not null default 'active' check (status in ('active', 'archived')),
  stage text not null default 'concept' check (stage in ('concept')),
  brief jsonb not null,
  site jsonb not null,
  -- Which saved design is current. Null until the first design is made.
  head integer,
  -- True when the brief changed after the current design was made from it.
  brief_changed boolean not null default false,
  -- Goes up on every save. Used to refuse saves made from an old copy.
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projects_owner on public.projects (owner_id, updated_at desc);

-- People are matched by their confirmed email address.
create table public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  email text not null check (email = lower(email) and email like '%_@_%'),
  role text not null check (role in ('viewer', 'editor', 'reviewer')),
  added_at timestamptz not null default now(),
  primary key (project_id, email)
);
create index project_members_email on public.project_members (email);

create table public.designs (
  project_id uuid not null references public.projects (id) on delete cascade,
  seq integer not null,
  model jsonb not null,
  label text not null default '' check (char_length(label) <= 200),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (project_id, seq)
);

create table public.revisions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  number integer not null,
  note text not null default '' check (char_length(note) <= 300),
  name text not null,
  stage text not null,
  brief jsonb not null,
  site jsonb not null,
  model jsonb not null,
  -- Check results and the versions of the rules that produced them.
  checks jsonb not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (project_id, number)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  object_id text check (char_length(object_id) <= 60),
  body text not null check (char_length(body) between 1 and 2000),
  assignee text not null default '' check (char_length(assignee) <= 80),
  status text not null default 'open' check (status in ('open', 'blocking', 'resolved')),
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  author_email text not null default lower(auth.jwt() ->> 'email'),
  created_at timestamptz not null default now()
);
create index comments_project on public.comments (project_id, created_at);

create table public.files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  path text not null unique,
  name text not null check (char_length(name) between 1 and 200),
  kind text not null check (kind in ('survey', 'ground', 'drawing', 'photo', 'other')),
  size integer not null check (size between 1 and 26214400),
  mime text not null check (mime in ('application/pdf', 'image/png', 'image/jpeg')),
  uploaded_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Written only by an administrator with the service role, after checking the
-- person's licence. Users can never add or change a row here.
create table public.reviewer_credentials (
  user_id uuid not null references auth.users (id) on delete cascade,
  discipline text not null check (discipline in ('architecture', 'structure', 'services', 'fire_access', 'geotechnical')),
  licence_reference text not null,
  verified_by text not null,
  verified_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key (user_id, discipline)
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  revision_id uuid not null references public.revisions (id) on delete cascade,
  discipline text not null,
  decision text not null check (decision in ('approved_within_scope', 'changes_needed')),
  scope text not null check (char_length(scope) between 10 and 2000),
  reviewer_id uuid references auth.users (id) on delete set null,
  reviewer_email text not null,
  licence_reference text not null,
  created_at timestamptz not null default now()
);

create table public.audit_events (
  id bigint generated always as identity primary key,
  project_id uuid references public.projects (id) on delete cascade,
  actor_id uuid default auth.uid(),
  action text not null,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_project on public.audit_events (project_id, id desc);

create table public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  calls integer not null default 0,
  primary key (user_id, day)
);

-- Access helpers -----------------------------------------------------------
create function public.project_role(p_project uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is null then null
    when exists (select 1 from public.projects where id = p_project and owner_id = auth.uid()) then 'owner'
    else (select role from public.project_members where project_id = p_project and email = lower(auth.jwt() ->> 'email'))
  end;
$$;

create function public.forbid_change() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Saved revisions and reviews never change.' using errcode = '42501';
end $$;
create trigger revisions_fixed before update on public.revisions for each row
  when (old.created_by is not distinct from new.created_by) execute function public.forbid_change();
create trigger reviews_fixed before update on public.reviews for each row
  when (old.reviewer_id is not distinct from new.reviewer_id) execute function public.forbid_change();

alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.designs enable row level security;
alter table public.revisions enable row level security;
alter table public.comments enable row level security;
alter table public.files enable row level security;
alter table public.reviewer_credentials enable row level security;
alter table public.reviews enable row level security;
alter table public.audit_events enable row level security;
alter table public.ai_usage enable row level security;

create policy read on public.projects for select to authenticated using (owner_id = (select auth.uid()) or public.project_role(id) is not null);
create policy remove on public.projects for delete to authenticated using (owner_id = (select auth.uid()));
create policy read on public.project_members for select to authenticated using (public.project_role(project_id) is not null);
create policy add on public.project_members for insert to authenticated with check (public.project_role(project_id) = 'owner');
create policy remove on public.project_members for delete to authenticated using (public.project_role(project_id) = 'owner');
create policy read on public.designs for select to authenticated using (public.project_role(project_id) is not null);
create policy read on public.revisions for select to authenticated using (public.project_role(project_id) is not null);
create policy read on public.comments for select to authenticated using (public.project_role(project_id) is not null);
create policy add on public.comments for insert to authenticated
  with check (public.project_role(project_id) is not null and author_id = (select auth.uid()) and author_email = lower((select auth.jwt()) ->> 'email'));
create policy change on public.comments for update to authenticated
  using (public.project_role(project_id) in ('owner', 'editor') or author_id = (select auth.uid()))
  with check (public.project_role(project_id) is not null);
create policy read on public.files for select to authenticated using (public.project_role(project_id) is not null);
create policy add on public.files for insert to authenticated
  with check (public.project_role(project_id) in ('owner', 'editor') and uploaded_by = (select auth.uid()) and split_part(path, '/', 1) = project_id::text);
create policy remove on public.files for delete to authenticated using (public.project_role(project_id) in ('owner', 'editor'));
create policy own on public.reviewer_credentials for select to authenticated using (user_id = (select auth.uid()));
create policy read on public.reviews for select to authenticated using (public.project_role(project_id) is not null);
create policy read on public.audit_events for select to authenticated using (public.project_role(project_id) in ('owner', 'editor'));
create policy own on public.ai_usage for select to authenticated using (user_id = (select auth.uid()));

-- Table rights are listed one by one. Anonymous visitors get none.
revoke all on all tables in schema public from anon, authenticated;
grant select, delete on public.projects to authenticated;
grant select, insert, delete on public.project_members, public.files to authenticated;
grant select on public.designs, public.revisions, public.reviews, public.reviewer_credentials, public.audit_events, public.ai_usage to authenticated;
grant select, insert on public.comments to authenticated;
grant update (status, assignee) on public.comments to authenticated;
grant all on all tables in schema public to service_role;

-- Write functions ----------------------------------------------------------
create function public.create_project(p_name text, p_brief jsonb, p_site jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if auth.uid() is null then raise exception 'Please log in.' using errcode = '42501'; end if;
  if (select count(*) from public.projects where owner_id = auth.uid()) >= 200 then
    raise exception 'You have reached the limit of 200 projects.' using errcode = 'P0429';
  end if;
  insert into public.projects (owner_id, name, brief, site) values (auth.uid(), p_name, p_brief, p_site) returning id into new_id;
  insert into public.audit_events (project_id, action) values (new_id, 'project.created');
  return new_id;
end $$;

-- Saves any part of a draft. Refuses when someone saved a newer copy first.
create function public.save_project(
  p_project uuid, p_version integer, p_patch jsonb default '{}', p_model jsonb default null,
  p_label text default '', p_from_brief boolean default false
) returns integer language plpgsql security definer set search_path = '' as $$
declare cur public.projects; next_seq integer;
begin
  if coalesce(public.project_role(p_project), '') not in ('owner', 'editor') then raise exception 'You cannot edit this project.' using errcode = '42501'; end if;
  select * into cur from public.projects where id = p_project for update;
  if cur.version <> p_version then raise exception 'This project was saved somewhere else.' using errcode = 'P0409'; end if;
  if octet_length(p_model::text) > 12000000 or octet_length(p_patch::text) > 500000 then raise exception 'This design is too large to save.' using errcode = 'P0413'; end if;
  if p_model is not null then
    next_seq := coalesce(cur.head, 0) + 1;
    delete from public.designs where project_id = p_project and (seq >= next_seq or seq < next_seq - 30);
    insert into public.designs (project_id, seq, model, label, created_by) values (p_project, next_seq, p_model, left(p_label, 200), auth.uid());
  end if;
  update public.projects set
    name = coalesce(p_patch ->> 'name', name),
    brief = coalesce(p_patch -> 'brief', brief),
    site = coalesce(p_patch -> 'site', site),
    status = coalesce(p_patch ->> 'status', status),
    head = coalesce(next_seq, head),
    brief_changed = case when p_model is not null and p_from_brief then false
                         when p_patch ? 'brief' and head is not null and (p_patch -> 'brief') <> brief then true else brief_changed end,
    version = version + 1, updated_at = now()
  where id = p_project;
  insert into public.audit_events (project_id, action, detail)
    values (p_project, 'draft.saved', jsonb_build_object('version', cur.version + 1, 'label', left(p_label, 200), 'keys', (select coalesce(jsonb_agg(k), '[]') from jsonb_object_keys(p_patch) k)));
  return cur.version + 1;
end $$;

-- Undo is -1 and redo is 1.
create function public.move_design(p_project uuid, p_version integer, p_step integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare cur public.projects;
begin
  if coalesce(public.project_role(p_project), '') not in ('owner', 'editor') then raise exception 'You cannot edit this project.' using errcode = '42501'; end if;
  select * into cur from public.projects where id = p_project for update;
  if cur.version <> p_version then raise exception 'This project was saved somewhere else.' using errcode = 'P0409'; end if;
  if p_step not in (-1, 1) or not exists (select 1 from public.designs where project_id = p_project and seq = cur.head + p_step) then
    raise exception 'There is nothing more to undo or redo.' using errcode = 'P0404';
  end if;
  update public.projects set head = head + p_step, version = version + 1, updated_at = now() where id = p_project;
  insert into public.audit_events (project_id, action) values (p_project, case p_step when -1 then 'draft.undo' else 'draft.redo' end);
  return cur.version + 1;
end $$;

-- Freezes the current draft. The content is copied here, not sent by the browser.
create function public.create_revision(p_project uuid, p_version integer, p_note text, p_checks jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare cur public.projects; n integer;
begin
  if coalesce(public.project_role(p_project), '') not in ('owner', 'editor') then raise exception 'You cannot edit this project.' using errcode = '42501'; end if;
  select * into cur from public.projects where id = p_project for update;
  if cur.version <> p_version then raise exception 'This project was saved somewhere else.' using errcode = 'P0409'; end if;
  if cur.head is null then raise exception 'Make a design before saving a revision.' using errcode = 'P0404'; end if;
  select coalesce(max(number), 0) + 1 into n from public.revisions where project_id = p_project;
  insert into public.revisions (project_id, number, note, name, stage, brief, site, model, checks, created_by)
    select p_project, n, left(p_note, 300), cur.name, cur.stage, cur.brief, cur.site, d.model, p_checks, auth.uid()
    from public.designs d where d.project_id = p_project and d.seq = cur.head;
  insert into public.audit_events (project_id, action, detail) values (p_project, 'revision.created', jsonb_build_object('number', n));
  return n;
end $$;

-- Only a verified, invited reviewer can record a review, for their own discipline.
create function public.record_review(p_revision uuid, p_discipline text, p_decision text, p_scope text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare rev public.revisions; cred public.reviewer_credentials; new_id uuid;
begin
  select * into rev from public.revisions where id = p_revision;
  if rev.id is null or coalesce(public.project_role(rev.project_id), '') <> 'reviewer' then raise exception 'Only an invited reviewer can do this.' using errcode = '42501'; end if;
  select * into cred from public.reviewer_credentials where user_id = auth.uid() and discipline = p_discipline and expires_at > now();
  if cred.user_id is null then raise exception 'Your licence for this discipline has not been verified.' using errcode = '42501'; end if;
  insert into public.reviews (project_id, revision_id, discipline, decision, scope, reviewer_id, reviewer_email, licence_reference)
    values (rev.project_id, rev.id, p_discipline, p_decision, p_scope, auth.uid(), lower(auth.jwt() ->> 'email'), cred.licence_reference) returning id into new_id;
  insert into public.audit_events (project_id, action, detail) values (rev.project_id, 'review.recorded', jsonb_build_object('revision', rev.number, 'discipline', p_discipline, 'decision', p_decision));
  return new_id;
end $$;

-- Counts one AI request. Returns false when today's allowance is used up.
create function public.use_ai_call(p_limit integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if auth.uid() is null then return false; end if;
  insert into public.ai_usage (user_id, day, calls) values (auth.uid(), current_date, 1)
    on conflict (user_id, day) do update set calls = public.ai_usage.calls + 1 returning calls into n;
  return n <= p_limit;
end $$;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.project_role, public.create_project, public.save_project, public.move_design, public.create_revision, public.record_review, public.use_ai_call to authenticated, service_role;

-- Private file storage -----------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('project-files', 'project-files', false, 26214400, array['application/pdf', 'image/png', 'image/jpeg']);
create policy "members read project files" on storage.objects for select to authenticated
  using (bucket_id = 'project-files' and exists (select 1 from public.projects p where p.id::text = (storage.foldername(objects.name))[1] and public.project_role(p.id) is not null));
create policy "editors add project files" on storage.objects for insert to authenticated
  with check (bucket_id = 'project-files' and exists (select 1 from public.projects p where p.id::text = (storage.foldername(objects.name))[1] and public.project_role(p.id) in ('owner', 'editor')));
create policy "editors remove project files" on storage.objects for delete to authenticated
  using (bucket_id = 'project-files' and exists (select 1 from public.projects p where p.id::text = (storage.foldername(objects.name))[1] and public.project_role(p.id) in ('owner', 'editor')));
