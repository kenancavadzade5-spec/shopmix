create schema shopmix_private;
revoke all on schema shopmix_private from public;
grant usage on schema shopmix_private to authenticated;
alter function public.delete_own_shopmix_account() set schema shopmix_private;
create function public.delete_own_shopmix_account() returns void language sql security invoker set search_path='' as $$ select shopmix_private.delete_own_shopmix_account() $$;
revoke all on function public.delete_own_shopmix_account() from public,anon;
grant execute on function public.delete_own_shopmix_account() to authenticated;
