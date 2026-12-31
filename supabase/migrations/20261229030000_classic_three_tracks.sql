-- «Пластинка»: в классическом вечере у каждого ровно три трека.

begin;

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
      and (
        select count(*) from public.items i
        where i.evening_id = p_evening and i.owner_id = rm.user_id
      ) <> 3;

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

commit;
