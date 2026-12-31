-- «Пластинка»: режим «Вечер по темам».
-- Три раунда, три случайные темы, по одному треку от участника в каждую.
-- Классический режим остаётся поведением по умолчанию.

begin;

-- ---------------------------------------------------------------------------
-- Схема
-- ---------------------------------------------------------------------------

alter table public.evenings
  add column mode text not null default 'classic'
  check (mode in ('classic', 'themed'));

create table public.evening_themes (
  id uuid primary key default gen_random_uuid(),
  evening_id uuid not null references public.evenings (id) on delete cascade,
  round_index int not null check (round_index between 1 and 3),
  prompt text not null check (char_length(prompt) between 1 and 200),
  created_at timestamptz not null default now(),
  unique (evening_id, round_index),
  unique (evening_id, prompt)
);

alter table public.items
  add column theme_id uuid references public.evening_themes (id) on delete cascade;

create index items_theme_idx on public.items (theme_id);

create unique index items_evening_owner_theme
  on public.items (evening_id, owner_id, theme_id)
  where theme_id is not null;

-- ---------------------------------------------------------------------------
-- Неизменность темы трека
-- ---------------------------------------------------------------------------

create or replace function public.items_keep_theme()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.theme_id is distinct from old.theme_id then
    raise exception 'theme_locked';
  end if;
  return new;
end;
$$;

drop trigger if exists items_keep_theme on public.items;

create trigger items_keep_theme
before update on public.items
for each row execute function public.items_keep_theme();

-- ---------------------------------------------------------------------------
-- Валидация тем
-- ---------------------------------------------------------------------------

create or replace function public.normalize_themes(p_mode text, p_themes text[])
returns text[]
language plpgsql
immutable
set search_path = public
as $$
declare
  v_clean text[];
begin
  if p_mode is null or p_mode not in ('classic', 'themed') then
    raise exception 'bad_mode';
  end if;

  if p_mode = 'classic' then
    return null;
  end if;

  if p_themes is null or array_length(p_themes, 1) is distinct from 3 then
    raise exception 'bad_themes';
  end if;

  select array_agg(btrim(t) order by ord) into v_clean
  from unnest(p_themes) with ordinality as x(t, ord);

  if exists (
    select 1 from unnest(v_clean) as x(value)
    where x.value is null or x.value = '' or char_length(x.value) > 200
  ) then
    raise exception 'bad_themes';
  end if;

  if (select count(distinct x.value) from unnest(v_clean) as x(value)) <> 3 then
    raise exception 'bad_themes';
  end if;

  return v_clean;
end;
$$;

revoke all on function public.normalize_themes(text, text[]) from public;

-- ---------------------------------------------------------------------------
-- RPC: комната и вечер с режимом
-- ---------------------------------------------------------------------------

drop function if exists public.create_room();

create or replace function public.create_room(
  p_mode text default 'classic',
  p_themes text[] default null
)
returns table (room_id uuid, secret text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room public.rooms;
  v_evening uuid;
  v_themes text[];
  i int;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  v_themes := public.normalize_themes(p_mode, p_themes);

  insert into public.rooms (owner_id) values (auth.uid()) returning * into v_room;
  insert into public.room_members (room_id, user_id, role)
    values (v_room.id, auth.uid(), 'owner');

  insert into public.evenings (room_id, mode)
    values (v_room.id, p_mode)
    returning id into v_evening;

  insert into public.evening_members (evening_id, user_id)
    values (v_evening, auth.uid());

  if p_mode = 'themed' then
    for i in 1..3 loop
      insert into public.evening_themes (evening_id, round_index, prompt)
        values (v_evening, i, v_themes[i]);
    end loop;
  end if;

  return query select v_room.id, v_room.secret;
end;
$$;

drop function if exists public.create_evening(uuid);

create or replace function public.create_evening(
  p_room uuid,
  p_mode text default 'classic',
  p_themes text[] default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_themes text[];
  i int;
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

  v_themes := public.normalize_themes(p_mode, p_themes);

  insert into public.evenings (room_id, mode)
    values (p_room, p_mode)
    returning id into v_id;

  insert into public.evening_members (evening_id, user_id)
    select v_id, user_id from public.room_members where room_id = p_room;

  if p_mode = 'themed' then
    for i in 1..3 loop
      insert into public.evening_themes (evening_id, round_index, prompt)
        values (v_id, i, v_themes[i]);
    end loop;
  end if;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Старт вечера: classic — как раньше, themed — тема → участники
-- ---------------------------------------------------------------------------

create or replace function public.start_evening(p_evening uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room uuid;
  v_status text;
  v_mode text;
  v_members int;
  v_ready int;
  v_missing int;
  v_items int;
  v_themes int;
  v_pos int := 0;
  v_owner uuid;
  v_item uuid;
  v_any boolean := false;
  v_theme record;
begin
  if not public.is_evening_member(p_evening) then
    raise exception 'not_member';
  end if;

  select room_id, status, mode into v_room, v_status, v_mode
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

  if v_mode = 'themed' then
    select count(*) into v_themes
    from public.evening_themes
    where evening_id = p_evening;

    if v_themes <> 3 then
      raise exception 'theme_missing';
    end if;

    select count(*) into v_missing
    from public.room_members rm
    cross join public.evening_themes t
    where rm.room_id = v_room
      and t.evening_id = p_evening
      and not exists (
        select 1 from public.items i
        where i.evening_id = p_evening
          and i.owner_id = rm.user_id
          and i.theme_id = t.id
      );

    if v_missing > 0 then
      raise exception 'theme_missing';
    end if;

    select count(*) into v_items from public.items where evening_id = p_evening;
    if v_items <> v_members * 3 then
      raise exception 'theme_missing';
    end if;
  else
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
  end if;

  update public.items set "position" = null where evening_id = p_evening;

  if v_mode = 'themed' then
    for v_theme in
      select id from public.evening_themes
      where evening_id = p_evening
      order by round_index
    loop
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
          and i.theme_id = v_theme.id
        limit 1;

        if v_item is not null then
          v_pos := v_pos + 1;
          update public.items set "position" = v_pos where id = v_item;
        end if;
        v_item := null;
      end loop;
    end loop;
  else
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
  end if;

  update public.evenings
    set status = 'live', phase = 'intro', current_position = 1, started_at = now()
    where id = p_evening;
end;
$$;

-- ---------------------------------------------------------------------------
-- Карточки: тема и раунд
-- ---------------------------------------------------------------------------

drop function if exists public.get_cards(uuid);

create or replace function public.get_cards(p_evening uuid)
returns table (
  item_id uuid,
  owner_id uuid,
  "position" int,
  theme_id uuid,
  round_index int,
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
    i.theme_id,
    t.round_index,
    i.teaser,
    i.created_at,
    (select count(*)::int from public.reactions r where r.item_id = i.id)
  from public.items i
  left join public.evening_themes t on t.id = i.theme_id
  where i.evening_id = p_evening
    and exists (
      select 1 from public.evening_members em
      where em.evening_id = p_evening and em.user_id = auth.uid()
    )
  order by i."position" nulls last, i.created_at;
$$;

-- ---------------------------------------------------------------------------
-- RLS: темы и вставка трека с темой
-- ---------------------------------------------------------------------------

alter table public.evening_themes enable row level security;

create policy evening_themes_select on public.evening_themes
  for select to authenticated
  using (
    exists (
      select 1 from public.evenings e
      where e.id = evening_id and public.is_member(e.room_id)
    )
  );

drop policy if exists items_insert on public.items;

create policy items_insert on public.items
  for insert to authenticated
  with check (
    owner_id = auth.uid()
    and public.is_evening_member(evening_id)
    and exists (
      select 1 from public.evenings e
      where e.id = evening_id and e.status = 'lobby'
    )
    and (
      (
        (select e.mode from public.evenings e where e.id = evening_id) = 'classic'
        and theme_id is null
      )
      or (
        (select e.mode from public.evenings e where e.id = evening_id) = 'themed'
        and theme_id is not null
        and exists (
          select 1 from public.evening_themes t
          where t.id = theme_id and t.evening_id = evening_id
        )
      )
    )
  );

-- ---------------------------------------------------------------------------
-- Гранты
-- ---------------------------------------------------------------------------

revoke all on function public.create_room(text, text[]) from public;
revoke all on function public.create_evening(uuid, text, text[]) from public;
revoke all on function public.get_cards(uuid) from public;

grant execute on function public.create_room(text, text[]) to authenticated;
grant execute on function public.create_evening(uuid, text, text[]) to authenticated;
grant execute on function public.get_cards(uuid) to authenticated;
grant execute on function public.start_evening(uuid) to authenticated;

grant select on public.evening_themes to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------

alter table public.evening_themes replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'evening_themes'
  ) then
    alter publication supabase_realtime add table public.evening_themes;
  end if;
end;
$$;

commit;
