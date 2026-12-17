create table public.wishlist_items (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  product_id integer not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);
create index wishlist_product_idx on public.wishlist_items(product_id);
alter table public.wishlist_items enable row level security;
revoke all on public.wishlist_items from public, anon, authenticated;
grant select, delete on public.wishlist_items to authenticated;
grant insert (product_id) on public.wishlist_items to authenticated;
create policy read_own on public.wishlist_items for select to authenticated
  using (user_id = (select auth.uid()));
create policy save_own on public.wishlist_items for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.products p where p.id = product_id and p.published
  ));
create policy remove_own on public.wishlist_items for delete to authenticated
  using (user_id = (select auth.uid()));
