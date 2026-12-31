-- «Пластинка»: реакцию можно отправить одним смайликом, без слова.

begin;

alter table public.reactions drop constraint if exists reactions_word_check;
alter table public.reactions
  add constraint reactions_word_check check (char_length(word) <= 24);

alter table public.reactions drop constraint if exists reactions_not_empty;
alter table public.reactions
  add constraint reactions_not_empty check (char_length(btrim(word)) + char_length(emoji) > 0);

commit;
