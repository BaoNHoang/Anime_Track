create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  avatar_id text not null default 'male-01',
  avatar_path text,
  banner_id text not null default 'banner-01',
  banner_path text,
  score_step numeric(2, 1) not null default 0.5,
  score_scale smallint not null default 10,
  favorites jsonb not null default '{"anime":[],"studios":[],"directors":[],"characters":[]}'::jsonb,
  username_normalized text generated always as (lower(username)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format_check check (
    username ~ '^[A-Za-z0-9_]{3,24}$'
  ),
  constraint profiles_username_normalized_unique unique (username_normalized),
  constraint profiles_avatar_id_check check (
    avatar_id in (
      'male-01', 'male-02', 'male-03', 'male-04', 'male-05',
      'female-01', 'female-02', 'female-03', 'female-04', 'female-05',
      'aot-eren', 'aot-mikasa', 'aot-levi', 'aot-armin'
    )
  ),
  constraint profiles_score_step_check check (score_step in (0.5, 1.0)),
  constraint profiles_score_scale_check check (score_scale in (10, 100)),
  constraint profiles_favorites_check check (
    jsonb_typeof(favorites) = 'object' and octet_length(favorites::text) <= 30000
  ),
  constraint profiles_banner_id_check check (
    banner_id in ('banner-01', 'banner-02', 'banner-03', 'banner-04', 'banner-05')
  ),
  constraint profiles_avatar_path_check check (
    avatar_path is null or avatar_path = user_id::text || '/avatar.webp'
  ),
  constraint profiles_banner_path_check check (
    banner_path is null or banner_path = user_id::text || '/banner.webp'
  )
);

alter table public.profiles
  add column if not exists avatar_id text not null default 'male-01',
  add column if not exists avatar_path text,
  add column if not exists banner_id text not null default 'banner-01',
  add column if not exists banner_path text,
  add column if not exists score_step numeric(2, 1) not null default 0.5,
  add column if not exists score_scale smallint not null default 10,
  add column if not exists favorites jsonb not null default '{"anime":[],"studios":[],"directors":[],"characters":[]}'::jsonb;

-- Replace the existing constraint as well as defining it for new projects.
alter table public.profiles
  drop constraint if exists profiles_avatar_id_check,
  add constraint profiles_avatar_id_check check (
    avatar_id in (
      'male-01', 'male-02', 'male-03', 'male-04', 'male-05',
      'female-01', 'female-02', 'female-03', 'female-04', 'female-05',
      'aot-eren', 'aot-mikasa', 'aot-levi', 'aot-armin'
    )
  );

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_favorites_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles add constraint profiles_favorites_check check (
      jsonb_typeof(favorites) = 'object' and octet_length(favorites::text) <= 30000
    );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_score_step_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles add constraint profiles_score_step_check
      check (score_step in (0.5, 1.0));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_score_scale_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles add constraint profiles_score_scale_check
      check (score_scale in (10, 100));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_banner_id_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles add constraint profiles_banner_id_check check (
      banner_id in ('banner-01', 'banner-02', 'banner-03', 'banner-04', 'banner-05')
    );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_avatar_path_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles add constraint profiles_avatar_path_check check (
      avatar_path is null or avatar_path = user_id::text || '/avatar.webp'
    );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_banner_path_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles add constraint profiles_banner_path_check check (
      banner_path is null or banner_path = user_id::text || '/banner.webp'
    );
  end if;
end
$$;

alter table public.profiles enable row level security;

revoke all on public.profiles from anon;
grant select, update on public.profiles to authenticated;

drop policy if exists "Users can read their own profile"
  on public.profiles;
create policy "Users can read their own profile"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own profile"
  on public.profiles;
create policy "Users can update their own profile"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'profile-media',
  'profile-media',
  false,
  1048576,
  array['image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 1048576,
  allowed_mime_types = array['image/webp'];

drop policy if exists "Users can read their own profile media"
  on storage.objects;
create policy "Users can read their own profile media"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'profile-media'
    and name in (
      (select auth.uid())::text || '/avatar.webp',
      (select auth.uid())::text || '/banner.webp'
    )
  );

drop policy if exists "Users can insert their own profile media"
  on storage.objects;
create policy "Users can insert their own profile media"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'profile-media'
    and name in (
      (select auth.uid())::text || '/avatar.webp',
      (select auth.uid())::text || '/banner.webp'
    )
  );

drop policy if exists "Users can update their own profile media"
  on storage.objects;
create policy "Users can update their own profile media"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'profile-media'
    and name in (
      (select auth.uid())::text || '/avatar.webp',
      (select auth.uid())::text || '/banner.webp'
    )
  )
  with check (
    bucket_id = 'profile-media'
    and name in (
      (select auth.uid())::text || '/avatar.webp',
      (select auth.uid())::text || '/banner.webp'
    )
  );

drop policy if exists "Users can delete their own profile media"
  on storage.objects;
create policy "Users can delete their own profile media"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'profile-media'
    and name in (
      (select auth.uid())::text || '/avatar.webp',
      (select auth.uid())::text || '/banner.webp'
    )
  );

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_username text;
begin
  if new.email_confirmed_at is null then
    return new;
  end if;

  requested_username := trim(new.raw_user_meta_data ->> 'username');
  if requested_username is null
    or requested_username !~ '^[A-Za-z0-9_]{3,24}$'
  then
    requested_username := 'user_' || left(replace(new.id::text, '-', ''), 12);
  end if;

  insert into public.profiles (user_id, username)
  values (new.id, requested_username)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

insert into public.profiles (user_id, username)
select
  id,
  'user_' || left(replace(id::text, '-', ''), 12)
from auth.users
where email_confirmed_at is not null
on conflict (user_id) do nothing;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  when (new.email_confirmed_at is not null)
  execute procedure public.handle_new_auth_user();

drop trigger if exists on_auth_user_confirmed on auth.users;
create trigger on_auth_user_confirmed
  after update of email_confirmed_at on auth.users
  for each row
  when (
    old.email_confirmed_at is null
    and new.email_confirmed_at is not null
  )
  execute procedure public.handle_new_auth_user();

create table if not exists public.tracked_anime (
  user_id uuid not null references auth.users(id) on delete cascade,
  anime_id integer not null,
  item jsonb not null,
  tracking_status text not null default 'plan_to_watch',
  anime_title text not null default '',
  anime_type text not null default '',
  user_score numeric(4, 2),
  progress integer not null default 0,
  added_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, anime_id),
  constraint tracked_anime_status_check check (
    tracking_status in (
      'watching',
      'completed',
      'on_hold',
      'dropped',
      'plan_to_watch'
    )
  ),
  constraint tracked_anime_progress_check check (progress >= 0),
  constraint tracked_anime_score_check check (
    user_score is null or (user_score >= 0 and user_score <= 10)
  ),
  constraint tracked_anime_item_object_check check (
    jsonb_typeof(item) = 'object'
  ),
  constraint tracked_anime_item_size_check check (
    octet_length(item::text) <= 100000
  ),
  constraint tracked_anime_title_length_check check (
    char_length(anime_title) <= 500
  ),
  constraint tracked_anime_type_length_check check (
    char_length(anime_type) <= 100
  )
);

alter table public.tracked_anime
  add column if not exists tracking_status text,
  add column if not exists anime_title text,
  add column if not exists anime_type text,
  add column if not exists user_score numeric(4, 2),
  add column if not exists progress integer,
  add column if not exists added_at timestamptz;

-- Keep 0.05-point stored values exact for half-point scores on a 100-point scale.
alter table public.tracked_anime
  alter column user_score type numeric(4, 2);

update public.tracked_anime
set
  tracking_status = coalesce(
    tracking_status,
    item ->> 'status',
    'plan_to_watch'
  ),
  anime_title = coalesce(
    anime_title,
    nullif(item #>> '{anime,titleEnglish}', ''),
    item #>> '{anime,title}',
    ''
  ),
  anime_type = coalesce(anime_type, item #>> '{anime,type}', ''),
  user_score = coalesce(user_score, (item ->> 'userScore')::numeric),
  progress = coalesce(progress, (item ->> 'progress')::integer, 0),
  added_at = coalesce(
    added_at,
    (item ->> 'addedAt')::timestamptz,
    updated_at
  )
where
  tracking_status is null
  or anime_title is null
  or anime_type is null
  or progress is null
  or added_at is null;

alter table public.tracked_anime
  alter column tracking_status set default 'plan_to_watch',
  alter column tracking_status set not null,
  alter column anime_title set default '',
  alter column anime_title set not null,
  alter column anime_type set default '',
  alter column anime_type set not null,
  alter column progress set default 0,
  alter column progress set not null,
  alter column added_at set default now(),
  alter column added_at set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'tracked_anime_status_check'
      and conrelid = 'public.tracked_anime'::regclass
  ) then
    alter table public.tracked_anime
      add constraint tracked_anime_status_check check (
        tracking_status in (
          'watching',
          'completed',
          'on_hold',
          'dropped',
          'plan_to_watch'
        )
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'tracked_anime_progress_check'
      and conrelid = 'public.tracked_anime'::regclass
  ) then
    alter table public.tracked_anime
      add constraint tracked_anime_progress_check check (progress >= 0);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'tracked_anime_score_check'
      and conrelid = 'public.tracked_anime'::regclass
  ) then
    alter table public.tracked_anime
      add constraint tracked_anime_score_check check (
        user_score is null or (user_score >= 0 and user_score <= 10)
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'tracked_anime_item_object_check'
      and conrelid = 'public.tracked_anime'::regclass
  ) then
    alter table public.tracked_anime
      add constraint tracked_anime_item_object_check check (
        jsonb_typeof(item) = 'object'
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'tracked_anime_item_size_check'
      and conrelid = 'public.tracked_anime'::regclass
  ) then
    alter table public.tracked_anime
      add constraint tracked_anime_item_size_check check (
        octet_length(item::text) <= 100000
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'tracked_anime_title_length_check'
      and conrelid = 'public.tracked_anime'::regclass
  ) then
    alter table public.tracked_anime
      add constraint tracked_anime_title_length_check check (
        char_length(anime_title) <= 500
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'tracked_anime_type_length_check'
      and conrelid = 'public.tracked_anime'::regclass
  ) then
    alter table public.tracked_anime
      add constraint tracked_anime_type_length_check check (
        char_length(anime_type) <= 100
      );
  end if;
end
$$;

create index if not exists tracked_anime_user_id_idx
  on public.tracked_anime (user_id);

create index if not exists tracked_anime_user_status_updated_idx
  on public.tracked_anime (user_id, tracking_status, updated_at desc);

create index if not exists tracked_anime_user_updated_idx
  on public.tracked_anime (user_id, updated_at desc);

create index if not exists tracked_anime_user_type_idx
  on public.tracked_anime (user_id, anime_type);

drop index if exists
  public.tracked_anime_user_added_idx,
  public.tracked_anime_user_score_idx,
  public.tracked_anime_title_search_idx,
  public.tracked_anime_title_ilike_idx;

-- Serialize new titles for each account so simultaneous Banime and direct
-- Data API writes cannot race past the same 5,000-title library quota. An
-- upsert of an existing title remains valid even when a legacy library is full.
create or replace function public.enforce_tracked_anime_quota()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.user_id::text, 581731)
  );
  if exists (
    select 1 from public.tracked_anime
    where user_id = new.user_id and anime_id = new.anime_id
  ) then
    return new;
  end if;
  if (
    select count(*) from public.tracked_anime where user_id = new.user_id
  ) >= 5000 then
    raise exception 'Library can hold at most 5,000 titles.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_tracked_anime_quota on public.tracked_anime;
create trigger enforce_tracked_anime_quota
  before insert on public.tracked_anime
  for each row execute function public.enforce_tracked_anime_quota();

alter table public.tracked_anime enable row level security;

drop policy if exists "Users can read their own tracked anime"
  on public.tracked_anime;
create policy "Users can read their own tracked anime"
  on public.tracked_anime
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own tracked anime"
  on public.tracked_anime;
create policy "Users can insert their own tracked anime"
  on public.tracked_anime
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own tracked anime"
  on public.tracked_anime;
create policy "Users can update their own tracked anime"
  on public.tracked_anime
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own tracked anime"
  on public.tracked_anime;
create policy "Users can delete their own tracked anime"
  on public.tracked_anime
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.library_revisions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision uuid not null
);

alter table public.library_revisions enable row level security;
revoke all on public.library_revisions from public, anon, authenticated;
grant select on public.library_revisions to authenticated;

drop policy if exists "Users can read their own library revision"
  on public.library_revisions;
create policy "Users can read their own library revision"
  on public.library_revisions
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create schema if not exists private;

-- One revision per affected owner per statement, including bulk writes.
create or replace function private.update_library_revisions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  affected_owners uuid[];
begin
  if tg_op = 'UPDATE' then
    select array(
      select user_id from changed_rows
      union
      select user_id from previous_rows
    ) into affected_owners;
  else
    select array(select distinct user_id from changed_rows) into affected_owners;
  end if;

  -- The owner is already absent when account deletion cascades to its library.
  insert into public.library_revisions (user_id, revision)
  select users.id, pg_catalog.gen_random_uuid()
  from auth.users as users
  where users.id = any(affected_owners)
  order by users.id
  on conflict (user_id) do update set revision = excluded.revision;
  return null;
end;
$$;

revoke all on function private.update_library_revisions()
  from public, anon, authenticated, service_role;

create or replace trigger library_revision_after_insert
  after insert on public.tracked_anime
  referencing new table as changed_rows
  for each statement execute function private.update_library_revisions();

create or replace trigger library_revision_after_update
  after update on public.tracked_anime
  referencing new table as changed_rows old table as previous_rows
  for each statement execute function private.update_library_revisions();

create or replace trigger library_revision_after_delete
  after delete on public.tracked_anime
  referencing old table as changed_rows
  for each statement execute function private.update_library_revisions();

create or replace function public.get_library_profile_summary()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with library_metrics as materialized (
    select
      tracking_status,
      user_score,
      progress,
      item->'anime'->>'duration' as duration,
      case when jsonb_typeof(item->'anime'->'genres') = 'array'
        then item->'anime'->'genres' else '[]'::jsonb end as genres,
      case when jsonb_typeof(item->'previousWatches') = 'array'
        then item->'previousWatches' else '[]'::jsonb end as previous_watches
    from public.tracked_anime
    where user_id = (select auth.uid())
  ), watch_metrics as (
    select
      tracking_status,
      user_score,
      jsonb_array_length(previous_watches) > 0 as rewatched,
      progress + coalesce((
        select sum((watch->>'progress')::numeric)
        from jsonb_array_elements(previous_watches) as entries(watch)
        where jsonb_typeof(watch->'progress') = 'number'
      ), 0) as lifetime_progress,
      -- Match durationMinutes in the browser, including its 24-minute fallback.
      coalesce(nullif(
        60 * coalesce(substring(lower(duration) from '([0-9]+(?:[.][0-9]+)?)[[:space:]]*hr')::numeric, 0)
        + coalesce(substring(lower(duration) from '([0-9]+(?:[.][0-9]+)?)[[:space:]]*min')::numeric, 0),
        0
      ), 24) as episode_minutes
    from library_metrics
  ), totals as (
    select
      count(*) as total,
      count(*) filter (where tracking_status = 'watching') as watching,
      count(*) filter (where tracking_status = 'completed' or rewatched) as lifetime_completed,
      count(*) filter (where tracking_status = 'completed') as completed,
      count(*) filter (where tracking_status = 'plan_to_watch') as planned,
      coalesce(sum(lifetime_progress), 0) as episodes_watched,
      coalesce(sum(lifetime_progress * episode_minutes), 0) / 1440 as days_watched,
      avg(user_score) as average_score
    from watch_metrics
  ), favorite_genres as (
    select value #>> '{}' as genre, count(*) as count
    from library_metrics
    cross join lateral jsonb_array_elements(genres) as entries(value)
    where jsonb_typeof(value) = 'string'
    group by 1
    order by count desc, (value #>> '{}') collate "en-US-x-icu"
    limit 5
  ), recent_items as (
    select item, updated_at, anime_id
    from public.tracked_anime
    where user_id = (select auth.uid()) and item ? 'anime'
    order by updated_at desc, anime_id
    limit 12
  ), airing_items as (
    select item, updated_at, anime_id
    from public.tracked_anime
    where user_id = (select auth.uid())
      and tracking_status in ('watching', 'plan_to_watch')
      and item->'anime'->>'status' = 'Currently Airing'
    order by updated_at desc, anime_id
    limit 100
  )
  select jsonb_build_object(
    'stats', jsonb_strip_nulls(jsonb_build_object(
      'total', total,
      'watching', watching,
      'completed', lifetime_completed,
      'episodesWatched', episodes_watched,
      'daysWatched', days_watched,
      'averageScore', average_score
    )),
    'statusCounts', jsonb_build_object('completed', completed, 'plan_to_watch', planned),
    'favoriteGenres', (
      select coalesce(jsonb_agg(favorite_genres order by count desc, genre collate "en-US-x-icu"), '[]'::jsonb)
      from favorite_genres
    ),
    'recentItems', (
      select coalesce(jsonb_agg(item order by updated_at desc, anime_id), '[]'::jsonb)
      from recent_items
    ),
    'airingItems', (
      select coalesce(jsonb_agg(item order by updated_at desc, anime_id), '[]'::jsonb)
      from airing_items
    )
  ) from totals;
$$;

revoke all on function public.get_library_profile_summary() from public, anon, authenticated, service_role;
grant execute on function public.get_library_profile_summary() to authenticated;

create table if not exists public.release_notifications (
  user_id uuid not null references auth.users(id) on delete cascade,
  anime_id integer not null,
  notification_id text not null,
  title text not null,
  image_url text not null default '',
  released_at timestamptz not null,
  tracking_status text not null,
  notification_type text not null default 'episode',
  episode_number integer,
  source_anime_id integer,
  source_title text,
  premiere_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, notification_id),
  constraint release_notifications_anime_id_check check (
    anime_id > 0 and anime_id <= 10000000
  ),
  constraint release_notifications_id_length_check check (
    char_length(notification_id) between 1 and 80
  ),
  constraint release_notifications_title_length_check check (
    char_length(title) between 1 and 500
  ),
  constraint release_notifications_image_length_check check (
    char_length(image_url) <= 2048
  ),
  constraint release_notifications_status_check check (
    tracking_status in ('watching', 'plan_to_watch', 'completed', 'on_hold')
  ),
  constraint release_notifications_type_check check (
    notification_type in ('episode', 'season')
  ),
  constraint release_notifications_episode_check check (
    episode_number is null or (episode_number > 0 and episode_number <= 100000)
  ),
  constraint release_notifications_source_anime_check check (
    source_anime_id is null or (source_anime_id > 0 and source_anime_id <= 10000000)
  ),
  constraint release_notifications_source_title_length_check check (
    source_title is null or char_length(source_title) <= 500
  )
);

alter table public.release_notifications
  add column if not exists notification_type text not null default 'episode',
  add column if not exists episode_number integer,
  add column if not exists source_anime_id integer,
  add column if not exists source_title text,
  add column if not exists premiere_at timestamptz;

alter table public.release_notifications
  drop constraint if exists release_notifications_pkey,
  add constraint release_notifications_pkey
    primary key (user_id, notification_id),
  drop constraint if exists release_notifications_status_check,
  add constraint release_notifications_status_check check (
    tracking_status in ('watching', 'plan_to_watch', 'completed', 'on_hold')
  ),
  drop constraint if exists release_notifications_type_check,
  add constraint release_notifications_type_check check (
    notification_type in ('episode', 'season')
  ),
  drop constraint if exists release_notifications_episode_check,
  add constraint release_notifications_episode_check check (
    episode_number is null or (episode_number > 0 and episode_number <= 100000)
  ),
  drop constraint if exists release_notifications_source_anime_check,
  add constraint release_notifications_source_anime_check check (
    source_anime_id is null or (source_anime_id > 0 and source_anime_id <= 10000000)
  ),
  drop constraint if exists release_notifications_source_title_length_check,
  add constraint release_notifications_source_title_length_check check (
    source_title is null or char_length(source_title) <= 500
  );

create index if not exists release_notifications_user_released_idx
  on public.release_notifications (user_id, released_at desc);

alter table public.release_notifications enable row level security;

revoke all on public.release_notifications from anon, authenticated;
grant select, insert, update, delete on public.release_notifications
  to authenticated;

drop policy if exists "Users can read their own release notifications"
  on public.release_notifications;
create policy "Users can read their own release notifications"
  on public.release_notifications
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own release notifications"
  on public.release_notifications;
create policy "Users can insert their own release notifications"
  on public.release_notifications
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own release notifications"
  on public.release_notifications;
create policy "Users can update their own release notifications"
  on public.release_notifications
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own release notifications"
  on public.release_notifications;
create policy "Users can delete their own release notifications"
  on public.release_notifications
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.release_notification_cursors (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_checked_at timestamptz not null,
  seen_season_ids jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.release_notification_cursors
  add column if not exists seen_season_ids jsonb not null default '[]'::jsonb;

alter table public.release_notification_cursors
  drop constraint if exists release_notification_cursors_seen_seasons_check,
  add constraint release_notification_cursors_seen_seasons_check check (
    jsonb_typeof(seen_season_ids) = 'array'
  );

alter table public.release_notification_cursors enable row level security;

revoke all on public.release_notification_cursors from anon, authenticated;
grant select, insert, update on public.release_notification_cursors
  to authenticated;

drop policy if exists "Users can read their own release cursor"
  on public.release_notification_cursors;
create policy "Users can read their own release cursor"
  on public.release_notification_cursors
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own release cursor"
  on public.release_notification_cursors;
create policy "Users can insert their own release cursor"
  on public.release_notification_cursors
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own release cursor"
  on public.release_notification_cursors;
create policy "Users can update their own release cursor"
  on public.release_notification_cursors
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Worker-owned sequel scan positions cannot be reset by a client's cursor sync.
create table if not exists public.release_season_scan_positions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  next_offset integer not null default 0 check (next_offset >= 0)
);

alter table public.release_season_scan_positions enable row level security;
revoke all on public.release_season_scan_positions from public, anon, authenticated;
drop policy if exists "Service role can manage sequel scan positions"
  on public.release_season_scan_positions;
create policy "Service role can manage sequel scan positions"
  on public.release_season_scan_positions
  for all to service_role using (true) with check (true);

-- release-push candidate lookup
-- Keep next_offset readable for one-time conversion of existing scan positions.
alter table public.release_season_scan_positions
  add column if not exists after_anime_id integer check (after_anime_id >= 0);

create or replace function public.get_release_push_candidates(p_user_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with season_position as (
    select coalesce(position.after_anime_id, (
      select tracked.anime_id
      from public.tracked_anime as tracked
      where tracked.user_id = p_user_id
        and tracked.anime_id > 0
        and tracked.tracking_status <> 'dropped'
        and position.next_offset > 0
      order by tracked.anime_id
      offset greatest(position.next_offset - 1, 0)
      limit 1
    ), 0) as anime_id
    from (select p_user_id as user_id) as requested
    left join public.release_season_scan_positions as position using (user_id)
  ), season_tail as (
    select anime_id, anime_title, tracking_status
    from public.tracked_anime
    where user_id = p_user_id
      and tracking_status <> 'dropped'
      and anime_id > (select anime_id from season_position)
    order by anime_id
    limit 3
  ), season_head as (
    select anime_id, anime_title, tracking_status
    from public.tracked_anime
    where user_id = p_user_id
      and tracking_status <> 'dropped'
      and anime_id > 0
      and anime_id <= (select anime_id from season_position)
    order by anime_id
    limit (3 - (select count(*) from season_tail))
  ), season_batch as (
    select season_tail.*, 0 as phase from season_tail
    union all
    select season_head.*, 1 as phase from season_head
  ), episode_rows as (
    select anime_id, anime_title, tracking_status,
      item #>> '{anime,imageUrl}' as image_url,
      item #>> '{anime,broadcast,day}' as broadcast_day,
      item #>> '{anime,broadcast,time}' as broadcast_time,
      item #>> '{anime,broadcast,timezone}' as broadcast_timezone,
      item #>> '{anime,broadcast,label}' as broadcast_label,
      item ->> 'releaseNotificationMode' as release_mode
    from public.tracked_anime
    where user_id = p_user_id
      and anime_id > 0
      and tracking_status in ('watching', 'plan_to_watch')
      and item #>> '{anime,status}' = 'Currently Airing'
      and coalesce(item ->> 'releaseNotificationMode', '') not in ('off', 'finale_only')
    order by anime_id
    -- The extra row lets the worker detect and reject an incomplete batch.
    limit 10001
  )
  select jsonb_build_object(
    'episodeRows', coalesce((select jsonb_agg(episode_rows order by anime_id) from episode_rows), '[]'::jsonb),
    'seasonRows', coalesce((select jsonb_agg(to_jsonb(season_batch) - 'phase' order by phase, anime_id) from season_batch), '[]'::jsonb)
  );
$$;

revoke all on function public.get_release_push_candidates(uuid) from public, anon, authenticated, service_role;
grant execute on function public.get_release_push_candidates(uuid) to service_role;

create or replace function public.rls_auto_enable()
returns event_trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  cmd record;
begin
  for cmd in
    select *
    from pg_event_trigger_ddl_commands()
    where command_tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      and object_type in ('table', 'partitioned table')
  loop
    if cmd.schema_name is not null
      and cmd.schema_name in ('public')
      and cmd.schema_name not in ('pg_catalog', 'information_schema')
      and cmd.schema_name not like 'pg_toast%'
      and cmd.schema_name not like 'pg_temp%'
    then
      begin
        execute format(
          'alter table if exists %s enable row level security',
          cmd.object_identity
        );
        raise log 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      exception
        when others then
          raise log 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      end;
    else
      raise log
        'rls_auto_enable: skip % (either system schema or not in enforced list: %.)',
        cmd.object_identity,
        cmd.schema_name;
    end if;
  end loop;
end;
$$;

revoke all privileges
  on function public.rls_auto_enable()
  from public, anon, authenticated, service_role;

drop event trigger if exists ensure_rls;
create event trigger ensure_rls
  on ddl_command_end
  execute function public.rls_auto_enable();

-- Web Push subscriptions are per-account and per-browser endpoint. Their
-- encryption keys are readable by the owner under the SELECT policy below.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  expiration_time bigint,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint push_subscriptions_endpoint_check check (endpoint ~ '^https://'),
  constraint push_subscriptions_endpoint_length_check check (char_length(endpoint) <= 2048),
  constraint push_subscriptions_p256dh_length_check check (char_length(p256dh) between 20 and 256),
  constraint push_subscriptions_auth_length_check check (char_length(auth) between 8 and 128)
);

create index if not exists push_subscriptions_user_updated_idx
  on public.push_subscriptions (user_id, updated_at desc);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

drop policy if exists "Users can read their own push subscriptions" on public.push_subscriptions;
create policy "Users can read their own push subscriptions" on public.push_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can insert their own push subscriptions" on public.push_subscriptions;
create policy "Users can insert their own push subscriptions" on public.push_subscriptions
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update their own push subscriptions" on public.push_subscriptions;
create policy "Users can update their own push subscriptions" on public.push_subscriptions
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "Users can delete their own push subscriptions" on public.push_subscriptions;
create policy "Users can delete their own push subscriptions" on public.push_subscriptions
  for delete to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.push_vapid_keys (
  id boolean primary key default true check (id),
  public_key text not null,
  private_key text not null,
  created_at timestamptz not null default now(),
  constraint push_vapid_public_length_check check (char_length(public_key) between 20 and 256),
  constraint push_vapid_private_length_check check (char_length(private_key) between 20 and 256)
);
alter table public.push_vapid_keys enable row level security;
revoke all on public.push_vapid_keys from public, anon, authenticated;
drop policy if exists "Service role can manage VAPID keys" on public.push_vapid_keys;
create policy "Service role can manage VAPID keys" on public.push_vapid_keys
  for all to service_role using (true) with check (true);

create table if not exists public.push_delivery_settings (
  id boolean primary key default true check (id),
  job_secret text not null default encode(gen_random_bytes(32), 'hex'),
  scan_after_user_id uuid,
  created_at timestamptz not null default now(),
  constraint push_delivery_secret_length_check check (char_length(job_secret) = 64)
);
alter table public.push_delivery_settings
  add column if not exists scan_after_user_id uuid;
insert into public.push_delivery_settings (id) values (true) on conflict (id) do nothing;
alter table public.push_delivery_settings enable row level security;
revoke all on public.push_delivery_settings from public, anon, authenticated;
drop policy if exists "Service role can read push delivery settings" on public.push_delivery_settings;
create policy "Service role can read push delivery settings" on public.push_delivery_settings
  for select to service_role using (true);
drop policy if exists "Service role can update push delivery settings" on public.push_delivery_settings;
create policy "Service role can update push delivery settings" on public.push_delivery_settings
  for update to service_role using (true) with check (true);

-- The scheduled caller includes a database-only random header. The Edge
-- Function verifies the same header before reading subscriptions or sending.
create extension if not exists pg_net;
create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'banime-release-push';
select cron.schedule(
  'banime-release-push',
  '*/15 * * * *',
  $$
    select net.http_post(
      url := 'https://wzbboqtbczveyalkzibb.supabase.co/functions/v1/release-push',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-banime-push-job', (select job_secret from public.push_delivery_settings where id = true)
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 10000
    );
  $$
);
