-- Storewide launch hold. Covers direct RPC calls and older clients as well.
create function shopmix_private.reject_new_orders() returns trigger
language plpgsql set search_path='' as $$
begin
  raise sqlstate 'PT403' using message='Checkout is paused';
end;
$$;
revoke all on function shopmix_private.reject_new_orders() from public,anon,authenticated;
create trigger shopmix_checkout_hold before insert on public.shopmix_orders
  for each statement execute function shopmix_private.reject_new_orders();
