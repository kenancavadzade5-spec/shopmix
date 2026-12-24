-- Keep the existing catalog API compatible with earlier deployments.
alter table public.products
  add column description text check (char_length(description) between 1 and 3000),
  add column seo_title text check (char_length(seo_title) between 1 and 100),
  add column seo_description text check (char_length(seo_description) between 1 and 220);

-- Existing deployments may already have the discounts migration.
do $$ begin
if to_regprocedure('public.shopmix_catalog()') is not null then
create view public.shopmix_storefront with (security_invoker=true) as
  select c.*,p.description,p.seo_title,p.seo_description
  from public.shopmix_catalog() c join public.products p on p.id=c.id
  where p.published;
revoke all on public.shopmix_storefront from public, anon, authenticated;
grant select on public.shopmix_storefront to anon, authenticated;
end if;
end $$;
