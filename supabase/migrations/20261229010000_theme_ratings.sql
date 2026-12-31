-- «Пластинка»: оценки 1–10 в тематическом вечере.
-- Вместо вопроса остальным слушатели оценивают, насколько трек отвечает теме.
-- Оценивают все, кроме владельца трека; трек вечера — по средней оценке.

begin;

-- ---------------------------------------------------------------------------
-- Схема
-- ---------------------------------------------------------------------------

alter table public.evenings drop constraint if exists evenings_phase_check;
alter table public.evenings
  add constraint evenings_phase_check
  check (phase in ('intro', 'context', 'listen', 'react', 'rate', 'reveal', 'question', 'closing'));

create table public.ratings (
  item_id uuid not null references public.items (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  score int not null check (score between 1 and 10),
  created_at timestamptz not null default now(),
  revealed_at timestamptz,
  primary key (item_id, user_id)
);

create index ratings_item_idx on public.ratings (item_id);
create index ratings_user_idx on public.ratings (user_id);

-- ---------------------------------------------------------------------------
-- Раскрытие оценок, когда проголосовали все, кроме владельца трека
-- ---------------------------------------------------------------------------

create or replace function public.reveal_when_all_rated()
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
  from public.ratings r
  where r.item_id = new.item_id;

  if v_done >= greatest(v_total - 1, 1) then
    update public.ratings
      set revealed_at = now()
      where item_id = new.item_id and revealed_at is null;
  end if;

  return new;
end;
$$;

drop trigger if exists ratings_reveal_all on public.ratings;

create trigger ratings_reveal_all
after insert on public.ratings
for each row execute function public.reveal_when_all_rated();

-- ---------------------------------------------------------------------------
-- Раскрытие ведущим трека
-- ---------------------------------------------------------------------------

create or replace function public.reveal_ratings(p_item uuid)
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
    raise exception 'not_item_owner';
  end if;
  if not public.is_evening_member(v_evening) then
    raise exception 'not_member';
  end if;

  update public.ratings
    set revealed_at = now()
    where item_id = p_item and revealed_at is null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Ручной трек вечера — только в классическом режиме
-- ---------------------------------------------------------------------------

create or replace function public.pick_track(p_evening uuid, p_item uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_mode text;
begin
  if not public.is_evening_member(p_evening) then
    raise exception 'not_member';
  end if;

  select mode into v_mode from public.evenings where id = p_evening;

  if v_mode is distinct from 'classic' then
    raise exception 'not_classic';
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

-- ---------------------------------------------------------------------------
-- Карточки: число оценок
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
  reaction_count int,
  rating_count int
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
    (select count(*)::int from public.reactions r where r.item_id = i.id),
    (select count(*)::int from public.ratings g where g.item_id = i.id)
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
-- Фазы: themed — react → rate → reveal → следующий трек
-- ---------------------------------------------------------------------------

create or replace function public.advance(p_evening uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_phase text;
  v_mode text;
  v_pos int;
  v_last int;
  v_item uuid;
begin
  if not public.is_evening_member(p_evening) then
    raise exception 'not_member';
  end if;

  select status, phase, current_position, mode
    into v_status, v_phase, v_pos, v_mode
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
    if v_mode = 'themed' then
      update public.evenings set phase = 'rate' where id = p_evening;
    else
      update public.reactions set revealed_at = now() where item_id = v_item and revealed_at is null;
      update public.evenings set phase = 'reveal' where id = p_evening;
    end if;
  elsif v_phase = 'rate' then
    update public.ratings set revealed_at = now() where item_id = v_item and revealed_at is null;
    update public.evenings set phase = 'reveal' where id = p_evening;
  elsif v_phase = 'reveal' then
    if v_mode = 'themed' then
      update public.reactions set revealed_at = now() where item_id = v_item and revealed_at is null;
      if v_pos < v_last then
        update public.evenings set phase = 'context', current_position = v_pos + 1 where id = p_evening;
      else
        update public.evenings set phase = 'closing' where id = p_evening;
      end if;
    else
      update public.evenings set phase = 'question' where id = p_evening;
    end if;
  elsif v_phase = 'question' then
    if v_pos < v_last then
      update public.evenings set phase = 'context', current_position = v_pos + 1 where id = p_evening;
    else
      update public.evenings set phase = 'closing' where id = p_evening;
    end if;
  elsif v_phase = 'closing' then
    update public.reactions set revealed_at = now() where item_id = v_item and revealed_at is null;
    update public.ratings set revealed_at = now() where item_id = v_item and revealed_at is null;
    update public.evenings
      set status = 'finished', phase = null, finished_at = now()
      where id = p_evening;
  else
    raise exception 'not_live';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.ratings enable row level security;

create policy ratings_select on public.ratings
  for select to authenticated
  using (
    user_id = auth.uid()
    or (revealed_at is not null and public.is_item_member(item_id))
  );

create policy ratings_insert on public.ratings
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.is_item_member(item_id)
    and user_id <> (select i.owner_id from public.items i where i.id = item_id)
    and score between 1 and 10
    and exists (
      select 1
      from public.items i
      join public.evenings e on e.id = i.evening_id
      where i.id = item_id
        and e.mode = 'themed'
        and e.status = 'live'
        and e.phase = 'rate'
    )
  );

-- ---------------------------------------------------------------------------
-- Гранты
-- ---------------------------------------------------------------------------

revoke all on function public.reveal_ratings(uuid) from public;
revoke all on function public.get_cards(uuid) from public;

grant execute on function public.reveal_ratings(uuid) to authenticated;
grant execute on function public.get_cards(uuid) to authenticated;
grant select, insert on public.ratings to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------

alter table public.ratings replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'ratings'
  ) then
    alter publication supabase_realtime add table public.ratings;
  end if;
end;
$$;

commit;
