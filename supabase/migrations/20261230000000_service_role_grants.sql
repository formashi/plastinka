-- «Пластинка»: возвращаем service_role полные права на public.
-- Нужно для Edge Functions: telegram-auth пишет профиль и tg_id от имени service_role.
-- В init-миграции права были сняты со всех ролей, и service_role остался без DML:
-- функции падали с «permission denied for table profiles».

begin;

grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all functions in schema public to service_role;

alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant all on functions to service_role;

commit;
