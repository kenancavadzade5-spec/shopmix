create table public.cart_items (
 user_id uuid not null references auth.users(id) on delete cascade,
 product_id integer not null references public.products(id) on delete cascade,
 quantity integer not null check(quantity between 1 and 99),
 primary key(user_id,product_id)
);
create index cart_product_idx on public.cart_items(product_id);
create table public.cart_promotions (
 code text primary key check(code ~ '^[A-Z0-9_-]{1,32}$'),
 percent_off integer not null check(percent_off between 1 and 100),
 expires_at timestamptz not null
);
alter table public.cart_items enable row level security;
alter table public.cart_promotions enable row level security;
revoke all on public.cart_items,public.cart_promotions from public,anon,authenticated;
create table public.shopmix_orders (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 status text not null default 'Pending confirmation',
 details jsonb not null,
 recipient text not null,
 phone text not null,
 address text not null
);
create index shopmix_orders_owner on public.shopmix_orders(user_id,created_at desc);
alter table public.shopmix_orders enable row level security;
revoke all on public.shopmix_orders from public,anon,authenticated;

create function public.shopmix_cart(payload jsonb)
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
       if not exists(select 1 from public.products where id=pid and published) then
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
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'slug',p.slug,'name',p.name,
    'photo',p.photo,'category',p.category,'cents',p.cents,'qty',c.quantity) order by p.id),'[]'::jsonb),
    coalesce(sum(p.cents::bigint*c.quantity),0)
 into result,subtotal from public.cart_items c join public.products p on c.product_id=p.id
 where c.user_id=uid and p.published;
 delivery := case when subtotal>0 then 500 else 0 end;
 if promo<>'' then
   select percent_off into rate from public.cart_promotions where code=promo and expires_at>now();
   if rate is null then raise exception 'Invalid promotion'; end if;
   discount := round(subtotal*rate/100.0);
 end if;
 result := jsonb_build_object('items',result,'subtotal',subtotal,'delivery',delivery,
   'discount',discount,'total',subtotal+delivery-discount,'code',promo);
 if op='submit' then
   if subtotal=0 or payload->'quote' is distinct from result then raise exception 'Cart changed'; end if;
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
 return result;
end;
$$;
revoke all on function public.shopmix_cart(jsonb) from public,anon,authenticated;
grant execute on function public.shopmix_cart(jsonb) to authenticated;
