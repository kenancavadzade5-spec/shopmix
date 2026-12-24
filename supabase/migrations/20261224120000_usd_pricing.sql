-- No conversion: existing rows retain the currency in which their cents were entered.
alter table public.products add column currency text not null default 'AZN'
  check (currency in ('AZN','USD'));
alter table public.products alter column currency set default 'USD';

-- Snapshot the currency on new orders only. Pre-migration details remain unchanged.
create or replace function public.shopmix_cart(payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 uid uuid := auth.uid();
 op text := payload->>'op';
 pid int;
 qty int;
 line record;
 result jsonb;
 subtotal bigint;
 discount bigint := 0;
 delivery integer;
 saved jsonb;
 promo text := upper(trim(coalesce(payload->>'code','')));
 rate int;
 order_id uuid;
begin
 if uid is null then raise exception 'Login required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
 if op='history' then
   return (select coalesce(jsonb_agg(to_jsonb(o) order by o.created_at desc),'[]'::jsonb) from (
     select id,created_at,status,details from public.shopmix_orders
     where user_id=uid order by created_at desc limit 100) o);
 end if;
 if op in ('add','set','merge') then
   if op='merge' and jsonb_typeof(payload->'items') is distinct from 'object' then
     raise exception 'Invalid cart';
   end if;
   for line in select * from jsonb_each_text(case when op='merge' then payload->'items'
     else jsonb_build_object(payload->>'id',payload->'qty') end)
   loop
     pid := line.key::int;
     qty := line.value::int;
     if qty is null or qty not between 0 and 99 then raise exception 'Invalid quantity'; end if;
     if op='set' and qty=0 then
       delete from public.cart_items where user_id=uid and product_id=pid;
     else
       if not exists(select 1 from public.products where id=pid and published and (currency='USD' or op='merge')) then
         raise exception 'Unavailable product';
       end if;
       insert into public.cart_items as c (user_id,product_id,quantity) values(uid,pid,qty)
       on conflict(user_id,product_id) do update set quantity=case
         when op='set' then excluded.quantity
         when op='merge' then greatest(c.quantity,excluded.quantity)
         else least(99,c.quantity+excluded.quantity) end;
     end if;
   end loop;
 elsif op is null or op not in ('read','quote','submit') then
   raise exception 'Invalid operation';
 end if;
 -- Lock prices until the verified order snapshot and cart deletion commit.
 if op='submit' then
   perform p.id from public.products p join public.cart_items c on c.product_id=p.id
     where c.user_id=uid order by p.id for share of p;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'slug',p.slug,'name',p.name,
    'photo',p.photo,'category',p.category,'cents',p.cents,'currency',p.currency,'qty',c.quantity) order by p.id),'[]'::jsonb),
    coalesce(sum(p.cents::bigint*c.quantity),0)
 into result,subtotal from public.cart_items c join public.products p on c.product_id=p.id
 where c.user_id=uid and p.published and p.currency='USD';
 -- Independent US shipping policy, in USD cents.
 delivery := 0;
 if promo<>'' then
   select percent_off into rate from public.cart_promotions where code=promo and expires_at>now();
   if rate is null then raise exception 'Invalid promotion'; end if;
   discount := round(subtotal*rate/100.0);
 end if;
 result := jsonb_build_object('currency','USD','items',result,'subtotal',subtotal,'delivery',delivery,
   'discount',discount,'total',subtotal+delivery-discount,'code',promo);
 if op='submit' then
   if subtotal=0 or ((payload->'quote') - 'saved') is distinct from result then raise exception 'Cart changed'; end if;
   if coalesce(length(btrim(payload->>'recipient')),0) not between 2 and 120
     or coalesce(payload->>'phone','') !~ '^[+]?[0-9]{7,15}$'
     or coalesce(length(btrim(payload->>'address')),0) not between 5 and 400 then
     raise exception 'Check delivery details';
   end if;
   insert into public.shopmix_orders(user_id,details,recipient,phone,address)
     values(uid,result,btrim(payload->>'recipient'),payload->>'phone',btrim(payload->>'address'))
     returning id into order_id;
   delete from public.cart_items where user_id=uid and product_id in
     (select (x->>'id')::int from jsonb_array_elements(result->'items') x);
   return jsonb_build_object('id',order_id);
 end if;
 -- These lines remain in the cart and never enter an order snapshot.
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'slug',p.slug,'name',p.name,
   'currency',p.currency,'cents',p.cents,'qty',c.quantity) order by p.id),'[]'::jsonb)
 into saved from public.cart_items c join public.products p on c.product_id=p.id
 where c.user_id=uid and p.published and p.currency<>'USD';
 return result || jsonb_build_object('saved',saved);
end;
$$;
revoke all on function public.shopmix_cart(jsonb) from public,anon,authenticated;
grant execute on function public.shopmix_cart(jsonb) to authenticated;

create or replace function public.shopmix_admin(payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  op text := payload->>'op';
  skip_rows int;
  result jsonb;
  product_id integer;
  product_name text;
  product_slug text;
  product_photo text;
  product_category text;
  price integer;
  denomination text;
  live boolean;
begin
  if not exists (select 1 from shopmix_private.admins where user_id=auth.uid()) then
    raise insufficient_privilege using message='Admin access required';
  end if;
  if op='check' then return jsonb_build_object('allowed',true,'currency','USD'); end if;

  if op='dashboard' then
    return jsonb_build_object(
      'products',(select count(*) from public.products),
      'published',(select count(*) from public.products where published),
      'customers',(select count(*) from public.profiles),
      'orders',(select count(*) from public.shopmix_orders),
      'pending',(select count(*) from public.shopmix_orders where status='Pending confirmation'),
      'recent',coalesce((select jsonb_agg(r order by r.created_at desc) from (
        select id,created_at,recipient,status,details->'total' as total,coalesce(details->>'currency','AZN') as currency
        from public.shopmix_orders order by created_at desc,id limit 5
      ) r),'[]'::jsonb));
  end if;

  if op in ('products','customers','orders') then
    skip_rows := coalesce((payload->>'page')::integer,0) * 20;
    if op='products' then
      select jsonb_agg(r order by r.id desc) into result from (
        select p.*,p.xmin::text as version from public.products p
        order by id desc limit 21 offset skip_rows
      ) r;
    elsif op='customers' then
      select jsonb_agg(r order by r.user_id) into result from (
        select p.user_id,p.first_name,p.last_name,u.email,p.phone,
          (select count(*) from public.shopmix_orders o where o.user_id=p.user_id) as orders
        from public.profiles p join auth.users u on u.id=p.user_id
        order by p.user_id limit 21 offset skip_rows
      ) r;
    else
      select jsonb_agg(r order by r.created_at desc,r.id) into result from (
        select id,created_at,recipient,phone,address,status,details,xmin::text as version
        from public.shopmix_orders order by created_at desc,id limit 21 offset skip_rows
      ) r;
    end if;
    return coalesce(result,'[]'::jsonb);
  end if;

  if op in ('create','update') then
    product_name := btrim(payload->>'name');
    product_category := btrim(payload->>'category');
    product_slug := payload->>'slug';
    product_photo := payload->>'photo';
    if op='update' and not (payload ? 'cents' or payload ? 'currency') then
      -- Changing metadata alone never re-denominates a legacy price.
      select cents,currency into price,denomination from public.products
        where id=(payload->>'id')::integer and xmin::text=payload->>'version' for update;
      if not found then raise sqlstate 'PT409' using message='Record changed'; end if;
    else
      if payload->>'currency' is distinct from 'USD' or jsonb_typeof(payload->'cents') is distinct from 'number'
         or (payload->>'cents') !~ '^[0-9]+$'
      then raise invalid_parameter_value using message='Explicit USD price required'; end if;
      price := (payload->>'cents')::integer;
      denomination := 'USD';
    end if;
    live := (payload->>'published')::boolean;
    if not coalesce(
      length(product_name) between 1 and 160 and length(product_category) between 1 and 80
      and length(product_slug) between 1 and 120 and product_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
      and product_photo ~ '^[a-zA-Z0-9_-]{1,120}[.](png|jpg|jpeg|webp|avif)$'
      and price>0 and jsonb_typeof(payload->'published')='boolean',false)
    then raise invalid_parameter_value using message='Invalid product'; end if;
    if op='create' then
      insert into public.products(name,slug,category,photo,cents,currency,published)
        values(product_name,product_slug,product_category,product_photo,price,denomination,live)
        returning id into product_id;
    else
      update public.products set name=product_name,slug=product_slug,category=product_category,
        photo=product_photo,cents=price,currency=denomination,published=live
        where id=(payload->>'id')::integer and xmin::text=payload->>'version'
        returning id into product_id;
    end if;
  elsif op='delete' then
    delete from public.products where id=(payload->>'id')::integer and xmin::text=payload->>'version'
      returning id into product_id;
  elsif op='status' then
    if coalesce(payload->>'status','') not in
      ('Pending confirmation','Confirmed','Processing','Shipped','Out for delivery','Delivered','Cancelled','Returned')
    then raise invalid_parameter_value using message='Invalid status'; end if;
    update public.shopmix_orders set status=payload->>'status'
      where id=(payload->>'id')::uuid and xmin::text=payload->>'version';
  else
    raise invalid_parameter_value using message='Invalid operation';
  end if;
  if not found then raise sqlstate 'PT409' using message='Record changed'; end if;
  return jsonb_build_object('ok',true,'product_id',product_id);
end;
$$;
revoke all on function public.shopmix_admin(jsonb) from public,anon,authenticated;
grant execute on function public.shopmix_admin(jsonb) to authenticated;
