-- «Пластинка» — схема, RLS и функции вечера-разбора треков.
-- Применяется через `supabase db push` или Supabase CLI.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Таблицы
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  tg_id bigint unique,
  first_name text not null default 'Гость',
  username text,
  photo_url text,
  tz text,
  created_at timestamptz not null default now()
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  secret text not null unique default encode(gen_random_bytes(12), 'hex'),
  owner_id uuid not null references auth.users (id) on delete cascade,
  max_members int not null default 5 check (max_members between 2 and 5),
  planned_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.room_members (
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'guest' check (role in ('owner', 'guest')),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table public.evenings (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  status text not null default 'lobby' check (status in ('lobby', 'live', 'finished')),
  phase text check (phase in ('intro', 'context', 'listen', 'react', 'reveal', 'question', 'closing')),
  current_position int not null default 0,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);

create unique index evenings_one_active
  on public.evenings (room_id)
  where status in ('lobby', 'live');

create table public.evening_members (
  evening_id uuid not null references public.evenings (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  ready boolean not null default false,
  primary key (evening_id, user_id)
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  evening_id uuid not null references public.evenings (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  "position" int,
  title text not null check (char_length(title) between 1 and 160),
  artist text not null default '' check (char_length(artist) <= 160),
  url text not null check (char_length(url) <= 2000),
  teaser text not null default '' check (char_length(teaser) <= 200),
  note text not null default '' check (char_length(note) <= 2000),
  question text not null default '' check (char_length(question) <= 300),
  visible_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index items_evening_position
  on public.items (evening_id, "position")
  where "position" is not null;

create table public.reactions (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  word text not null check (char_length(word) between 1 and 24),
  emoji text not null default '' check (char_length(emoji) <= 8),
  created_at timestamptz not null default now(),
  revealed_at timestamptz,
  unique (item_id, user_id)
);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  text text not null default '' check (char_length(text) <= 2000),
  updated_at timestamptz not null default now(),
  unique (item_id, user_id)
);

create table public.picks (
  evening_id uuid not null references public.evenings (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  item_id uuid not null references public.items (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (evening_id, user_id)
);

create table public.closings (
  evening_id uuid not null references public.evenings (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  text text not null default '' check (char_length(text) <= 300),
  created_at timestamptz not null default now(),
  primary key (evening_id, user_id)
);

create index room_members_user_idx on public.room_members (user_id);
create index evenings_room_idx on public.evenings (room_id);
create index evening_members_user_idx on public.evening_members (user_id);
create index items_evening_idx on public.items (evening_id);
create index items_owner_idx on public.items (owner_id);
create index reactions_item_idx on public.reactions (item_id);
create index notes_item_idx on public.notes (item_id);
create index picks_evening_idx on public.picks (evening_id);
create index closings_evening_idx on public.closings (evening_id);

-- ---------------------------------------------------------------------------
-- Вспомогательные функции
-- ---------------------------------------------------------------------------

create or replace function public.is_member(p_room uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.room_members
    where room_id = p_room and user_id = auth.uid()
  );
$$;

create or replace function public.is_evening_member(p_evening uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.evening_members
    where evening_id = p_evening and user_id = auth.uid()
  );
$$;

create or replace function public.is_item_member(p_item uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.items i
    join public.evening_members em on em.evening_id = i.evening_id
    where i.id = p_item and em.user_id = auth.uid()
  );
$$;

create or replace function public.is_finished_item(p_item uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.items i
    join public.evenings e on e.id = i.evening_id
    where i.id = p_item and e.status = 'finished'
  );
$$;

create or replace function public.shares_room(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.room_members me
    join public.room_members them on them.room_id = me.room_id
    where me.user_id = auth.uid() and them.user_id = p_user
  );
$$;

revoke all on function public.is_member(uuid) from public;
revoke all on function public.is_evening_member(uuid) from public;
revoke all on function public.is_item_member(uuid) from public;
revoke all on function public.is_finished_item(uuid) from public;
revoke all on function public.shares_room(uuid) from public;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.is_evening_member(uuid) to authenticated;
grant execute on function public.is_item_member(uuid) to authenticated;
grant execute on function public.is_finished_item(uuid) to authenticated;
grant execute on function public.shares_room(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Триггеры
-- ---------------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger notes_touch_updated_at
before update on public.notes
for each row execute function public.touch_updated_at();

create or replace function public.reveal_when_all_reacted()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_evening uuid;
  v_total int;
  v_done int;
begin
  select i.evening_id into v_evening from public.items i where i.id = new.item_id;
  select count(*) into v_total
  from public.evening_members em
  where em.evening_id = v_evening;

  select count(*) into v_done
  from public.reactions r
  where r.item_id = new.item_id;

  if v_total > 0 and v_done >= v_total then
    update public.reactions
      set revealed_at = now()
      where item_id = new.item_id and revealed_at is null;
  end if;

  return new;
end;
$$;

create trigger reactions_reveal_all
after insert on public.reactions
for each row execute function public.reveal_when_all_reacted();

-- ---------------------------------------------------------------------------
-- RPC: комнаты и вечера
-- ---------------------------------------------------------------------------

create or replace function public.create_room()
returns table (room_id uuid, secret text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms;
  v_evening uuid;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  insert into public.rooms (owner_id) values (auth.uid()) returning * into v_room;
  insert into public.room_members (room_id, user_id, role)
    values (v_room.id, auth.uid(), 'owner');
  insert into public.evenings (room_id) values (v_room.id) returning id into v_evening;
  insert into public.evening_members (evening_id, user_id)
    values (v_evening, auth.uid());

  return query select v_room.id, v_room.secret;
end;
$$;

create or replace function public.join_room(p_secret text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms;
  v_count int;
  v_lobby uuid;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  select * into v_room from public.rooms where secret = p_secret for update;
  if not found then
    raise exception 'room_not_found';
  end if;

  if exists (
    select 1 from public.room_members
    where room_id = v_room.id and user_id = auth.uid()
  ) then
    return v_room.id;
  end if;

  if exists (
    select 1 from public.evenings
    where room_id = v_room.id and status = 'live'
  ) then
    raise exception 'evening_live';
  end if;

  select count(*) into v_count
  from public.room_members
  where room_id = v_room.id;

  if v_count >= v_room.max_members then
    raise exception 'room_full';
  end if;

  insert into public.room_members (room_id, user_id, role)
    values (v_room.id, auth.uid(), 'guest');

  select id into v_lobby
  from public.evenings
  where room_id = v_room.id and status = 'lobby'
  order by created_at desc
  limit 1;

  if v_lobby is not null then
    insert into public.evening_members (evening_id, user_id)
      values (v_lobby, auth.uid())
      on conflict do nothing;
  end if;

  return v_room.id;
end;
$$;

create or replace function public.create_evening(p_room uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.is_member(p_room) then
    raise exception 'not_member';
  end if;

  if exists (
    select 1 from public.evenings
    where room_id = p_room and status in ('lobby', 'live')
  ) then
    raise exception 'active_exists';
  end if;

  insert into public.evenings (room_id) values (p_room) returning id into v_id;
  insert into public.evening_members (evening_id, user_id)
    select v_id, user_id from public.room_members where room_id = p_room;

  return v_id;
end;
$$;

create or replace function public.set_ready(p_evening uuid, p_ready boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.evening_members
    set ready = p_ready
    where evening_id = p_evening and user_id = auth.uid();

  if not found then
    raise exception 'not_member';
  end if;
end;
$$;

create or replace function public.start_evening(p_evening uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room uuid;
  v_status text;
  v_members int;
  v_ready int;
  v_missing int;
  v_items int;
  v_pos int := 0;
  v_owner uuid;
  v_item uuid;
  v_any boolean := false;
begin
  if not public.is_evening_member(p_evening) then
    raise exception 'not_member';
  end if;

  select room_id, status into v_room, v_status
  from public.evenings
  where id = p_evening
  for update;

  if v_status is distinct from 'lobby' then
    raise exception 'active_exists';
  end if;

  select count(*) into v_members from public.room_members where room_id = v_room;
  select count(*) into v_ready from public.evening_members where evening_id = p_evening and ready;
  if v_ready < v_members then
    raise exception 'not_ready';
  end if;

  select count(*) into v_missing
  from public.room_members rm
  where rm.room_id = v_room
    and not exists (
      select 1 from public.items i
      where i.evening_id = p_evening and i.owner_id = rm.user_id
    );
  if v_missing > 0 then
    raise exception 'no_tracks';
  end if;

  select count(*) into v_items from public.items where evening_id = p_evening;
  if v_items = 0 then
    raise exception 'empty_evening';
  end if;

  update public.items set "position" = null where evening_id = p_evening;

  loop
    v_any := false;
    for v_owner in
      select rm.user_id
      from public.room_members rm
      where rm.room_id = v_room
      order by rm.joined_at, rm.user_id
    loop
      select i.id into v_item
      from public.items i
      where i.evening_id = p_evening
        and i.owner_id = v_owner
        and i."position" is null
      order by i.created_at, i.id
      limit 1;

      if v_item is not null then
        v_pos := v_pos + 1;
        update public.items set "position" = v_pos where id = v_item;
        v_any := true;
      end if;
      v_item := null;
    end loop;
    exit when not v_any;
  end loop;

  update public.evenings
    set status = 'live', phase = 'intro', current_position = 1, started_at = now()
    where id = p_evening;
end;
$$;

create or replace function public.advance(p_evening uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_phase text;
  v_pos int;
  v_last int;
  v_item uuid;
begin
  if not public.is_evening_member(p_evening) then
    raise exception 'not_member';
  end if;

  select status, phase, current_position into v_status, v_phase, v_pos
  from public.evenings
  where id = p_evening
  for update;

  if v_status is distinct from 'live' or v_phase is null then
    raise exception 'not_live';
  end if;

  select i.id into v_item
  from public.items i
  where i.evening_id = p_evening and i."position" = v_pos
  limit 1;

  select coalesce(max("position"), 0) into v_last
  from public.items
  where evening_id = p_evening;

  if v_phase = 'intro' then
    update public.evenings set phase = 'context' where id = p_evening;
  elsif v_phase = 'context' then
    update public.items set visible_at = now() where id = v_item and visible_at is null;
    update public.evenings set phase = 'listen' where id = p_evening;
  elsif v_phase = 'listen' then
    update public.evenings set phase = 'react' where id = p_evening;
  elsif v_phase = 'react' then
    update public.reactions set revealed_at = now() where item_id = v_item and revealed_at is null;
    update public.evenings set phase = 'reveal' where id = p_evening;
  elsif v_phase = 'reveal' then
    update public.evenings set phase = 'question' where id = p_evening;
  elsif v_phase = 'question' then
    if v_pos < v_last then
      update public.evenings set phase = 'context', current_position = v_pos + 1 where id = p_evening;
    else
      update public.evenings set phase = 'closing' where id = p_evening;
    end if;
  elsif v_phase = 'closing' then
    update public.reactions set revealed_at = now() where item_id = v_item and revealed_at is null;
    update public.evenings
      set status = 'finished', phase = null, finished_at = now()
      where id = p_evening;
  else
    raise exception 'not_live';
  end if;
end;
$$;

create or replace function public.reveal_reactions(p_item uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_evening uuid;
begin
  select owner_id, evening_id into v_owner, v_evening
  from public.items where id = p_item;

  if v_owner is distinct from auth.uid() then
    raise exception 'not_owner';
  end if;
  if not public.is_evening_member(v_evening) then
    raise exception 'not_member';
  end if;

  update public.reactions
    set revealed_at = now()
    where item_id = p_item and revealed_at is null;
end;
$$;

create or replace function public.remove_member(p_room uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
begin
  select owner_id into v_owner from public.rooms where id = p_room;

  if v_owner is distinct from auth.uid() then
    raise exception 'not_owner';
  end if;
  if p_user = v_owner then
    raise exception 'not_owner';
  end if;
  if exists (
    select 1 from public.evenings where room_id = p_room and status = 'live'
  ) then
    raise exception 'room_busy';
  end if;

  delete from public.evening_members em
  using public.evenings e
  where em.evening_id = e.id
    and e.room_id = p_room
    and e.status = 'lobby'
    and em.user_id = p_user;

  delete from public.items i
  using public.evenings e
  where i.evening_id = e.id
    and e.room_id = p_room
    and e.status = 'lobby'
    and i.owner_id = p_user;

  delete from public.room_members
  where room_id = p_room and user_id = p_user;
end;
$$;

create or replace function public.pick_track(p_evening uuid, p_item uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_evening_member(p_evening) then
    raise exception 'not_member';
  end if;
  if not exists (
    select 1 from public.evenings
    where id = p_evening and status = 'live' and phase = 'closing'
  ) then
    raise exception 'not_closing';
  end if;
  if not exists (
    select 1 from public.items where id = p_item and evening_id = p_evening
  ) then
    raise exception 'bad_item';
  end if;

  insert into public.picks (evening_id, user_id, item_id)
    values (p_evening, auth.uid(), p_item)
    on conflict (evening_id, user_id)
    do update set item_id = excluded.item_id, created_at = now();
end;
$$;

create or replace function public.finish_evening(p_evening uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_evening_member(p_evening) then
    raise exception 'not_member';
  end if;

  update public.evenings
    set status = 'finished', phase = null, finished_at = now()
    where id = p_evening and status = 'live' and phase = 'closing';

  if not found then
    raise exception 'not_closing';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Проекция карточек: тизеры и счётчики реакций для всех участников
-- ---------------------------------------------------------------------------

create or replace function public.get_cards(p_evening uuid)
returns table (
  item_id uuid,
  owner_id uuid,
  "position" int,
  teaser text,
  created_at timestamptz,
  reaction_count int
)
language sql
stable
security definer
set search_path = public
as $$
  select
    i.id,
    i.owner_id,
    i."position",
    i.teaser,
    i.created_at,
    (select count(*)::int from public.reactions r where r.item_id = i.id)
  from public.items i
  where i.evening_id = p_evening
    and exists (
      select 1 from public.evening_members em
      where em.evening_id = p_evening and em.user_id = auth.uid()
    )
  order by i."position" nulls last, i.created_at;
$$;

revoke all on function public.create_room() from public;
revoke all on function public.join_room(text) from public;
revoke all on function public.create_evening(uuid) from public;
revoke all on function public.set_ready(uuid, boolean) from public;
revoke all on function public.start_evening(uuid) from public;
revoke all on function public.advance(uuid) from public;
revoke all on function public.reveal_reactions(uuid) from public;
revoke all on function public.remove_member(uuid, uuid) from public;
revoke all on function public.pick_track(uuid, uuid) from public;
revoke all on function public.finish_evening(uuid) from public;
revoke all on function public.get_cards(uuid) from public;

grant execute on function public.create_room() to authenticated;
grant execute on function public.join_room(text) to authenticated;
grant execute on function public.create_evening(uuid) to authenticated;
grant execute on function public.set_ready(uuid, boolean) to authenticated;
grant execute on function public.start_evening(uuid) to authenticated;
grant execute on function public.advance(uuid) to authenticated;
grant execute on function public.reveal_reactions(uuid) to authenticated;
grant execute on function public.remove_member(uuid, uuid) to authenticated;
grant execute on function public.pick_track(uuid, uuid) to authenticated;
grant execute on function public.finish_evening(uuid) to authenticated;
grant execute on function public.get_cards(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.evenings enable row level security;
alter table public.evening_members enable row level security;
alter table public.items enable row level security;
alter table public.reactions enable row level security;
alter table public.notes enable row level security;
alter table public.picks enable row level security;
alter table public.closings enable row level security;

create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.shares_room(id));

create policy profiles_insert on public.profiles
  for insert to authenticated
  with check (id = auth.uid());

create policy profiles_update on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy rooms_select on public.rooms
  for select to authenticated
  using (public.is_member(id));

create policy rooms_insert on public.rooms
  for insert to authenticated
  with check (owner_id = auth.uid());

create policy rooms_update on public.rooms
  for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy room_members_select on public.room_members
  for select to authenticated
  using (public.is_member(room_id));

create policy evenings_select on public.evenings
  for select to authenticated
  using (public.is_member(room_id));

create policy evening_members_select on public.evening_members
  for select to authenticated
  using (public.is_evening_member(evening_id));

create policy evening_members_update on public.evening_members
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy items_select on public.items
  for select to authenticated
  using (
    owner_id = auth.uid()
    or (visible_at is not null and public.is_evening_member(evening_id))
  );

create policy items_insert on public.items
  for insert to authenticated
  with check (
    owner_id = auth.uid()
    and public.is_evening_member(evening_id)
    and exists (
      select 1 from public.evenings e
      where e.id = evening_id and e.status = 'lobby'
    )
  );

create policy items_update on public.items
  for update to authenticated
  using (
    owner_id = auth.uid()
    and exists (
      select 1 from public.evenings e
      where e.id = evening_id and e.status = 'lobby'
    )
  )
  with check (owner_id = auth.uid());

create policy items_delete on public.items
  for delete to authenticated
  using (
    owner_id = auth.uid()
    and exists (
      select 1 from public.evenings e
      where e.id = evening_id and e.status = 'lobby'
    )
  );

create policy reactions_select on public.reactions
  for select to authenticated
  using (
    user_id = auth.uid()
    or (revealed_at is not null and public.is_item_member(item_id))
  );

create policy reactions_insert on public.reactions
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.is_item_member(item_id)
    and exists (
      select 1
      from public.items i
      join public.evenings e on e.id = i.evening_id
      where i.id = item_id and e.status = 'live' and e.phase = 'react'
    )
  );

create policy notes_select on public.notes
  for select to authenticated
  using (
    user_id = auth.uid()
    or (public.is_item_member(item_id) and public.is_finished_item(item_id))
  );

create policy notes_insert on public.notes
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_item_member(item_id));

create policy notes_update on public.notes
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy picks_select on public.picks
  for select to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.evenings e
      where e.id = evening_id and e.status = 'finished' and public.is_evening_member(e.id)
    )
  );

create policy picks_insert on public.picks
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.is_evening_member(evening_id)
    and exists (
      select 1 from public.evenings e
      where e.id = evening_id and e.status = 'live' and e.phase = 'closing'
    )
  );

create policy picks_update on public.picks
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy closings_select on public.closings
  for select to authenticated
  using (
    user_id = auth.uid()
    or (
      public.is_evening_member(evening_id)
      and exists (
        select 1 from public.evenings e
        where e.id = evening_id and e.status = 'finished'
      )
    )
  );

create policy closings_insert on public.closings
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.is_evening_member(evening_id)
    and exists (
      select 1 from public.evenings e
      where e.id = evening_id and e.status = 'live' and e.phase = 'closing'
    )
  );

create policy closings_update on public.closings
  for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.evenings e
      where e.id = evening_id and e.status = 'live' and e.phase = 'closing'
    )
  );

-- ---------------------------------------------------------------------------
-- Гранты
-- ---------------------------------------------------------------------------

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: публикация и replica identity для RLS-фильтрации
-- ---------------------------------------------------------------------------

alter table public.profiles replica identity full;
alter table public.rooms replica identity full;
alter table public.room_members replica identity full;
alter table public.evenings replica identity full;
alter table public.evening_members replica identity full;
alter table public.items replica identity full;
alter table public.reactions replica identity full;
alter table public.notes replica identity full;
alter table public.picks replica identity full;
alter table public.closings replica identity full;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'rooms', 'room_members', 'evenings', 'evening_members',
    'items', 'reactions', 'notes', 'picks', 'closings'
  ]
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
