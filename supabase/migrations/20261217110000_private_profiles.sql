create table public.profiles (
 user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
 first_name text not null default '' check (char_length(first_name)<=80),
 last_name text not null default '' check (char_length(last_name)<=80),
 phone text not null default '' check(phone='' or phone ~ '^[+]?[0-9]{7,15}$'),
 address text not null default '' check(char_length(address)<=400),
 notifications boolean not null default false
);
alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
grant select,insert,update(first_name,last_name,phone,address,notifications) on public.profiles to authenticated;
create policy own_read on public.profiles for select to authenticated using (user_id=(select auth.uid()));
create policy own_insert on public.profiles for insert to authenticated with check(user_id=(select auth.uid()));
create policy own_update on public.profiles for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

create function public.delete_own_shopmix_account() returns void
language plpgsql security definer set search_path='' as $$
begin
 delete from auth.users where id=auth.uid() and last_sign_in_at>now()-interval '5 minutes'
 and raw_app_meta_data->>'provider'='google';
 if not found then raise exception 'Fresh Google sign-in required'; end if;
end;
$$;
revoke all on function public.delete_own_shopmix_account() from public,anon,authenticated;
grant execute on function public.delete_own_shopmix_account() to authenticated;
