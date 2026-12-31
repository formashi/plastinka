-- «Пластинка»: карточки трека несут название и исполнителя.
-- Нужно для тематического лобби: чужие треки показываются с названием.

begin;

drop function if exists public.get_cards(uuid);

create or replace function public.get_cards(p_evening uuid)
returns table (
  item_id uuid,
  owner_id uuid,
  "position" int,
  theme_id uuid,
  round_index int,
  title text,
  artist text,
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
    i.title,
    i.artist,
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

revoke all on function public.get_cards(uuid) from public;
grant execute on function public.get_cards(uuid) to authenticated;

commit;
