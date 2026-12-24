-- Defer catalog lookup until runtime so fresh installs can replay timestamp order.
drop view if exists public.shopmix_storefront;
create function public.shopmix_storefront()
returns table(id integer, slug text, name text, category text, photo text, currency text,
  cents integer, original_cents integer, minimum_cents integer,
  description text, seo_title text, seo_description text)
language plpgsql stable security invoker set search_path='' as $$
begin
  return query
    select c.*,p.description,p.seo_title,p.seo_description
    from public.shopmix_catalog() c join public.products p on p.id=c.id
    where p.published;
end;
$$;
revoke all on function public.shopmix_storefront() from public;
grant execute on function public.shopmix_storefront() to anon,authenticated;
