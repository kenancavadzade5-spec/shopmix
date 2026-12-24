-- Preserve existing codes and the order snapshots that used them.
alter table public.cart_promotions drop constraint cart_promotions_pkey;
alter table public.cart_promotions
  alter column code drop not null,
  alter column percent_off drop not null,
  add column id uuid primary key default gen_random_uuid(),
  add column product_id integer references public.products(id) on delete cascade,
  add column fixed_cents integer check (fixed_cents>0),
  add column starts_at timestamptz not null default '1970-01-01 UTC',
  add column minimum_cents integer not null default 0 check (minimum_cents>=0),
  add column use_limit integer check (use_limit>0),
  add column used bigint not null default 0 check (used>=0),
  add column enabled boolean not null default true,
  add unique(code), add unique(product_id),
  add check (num_nonnulls(code,product_id)=1),
  add check (num_nonnulls(percent_off,fixed_cents)=1),
  add check (starts_at<expires_at),
  add check (use_limit is null or use_limit>=used);

create function shopmix_private.savings(amount bigint, percentage int, fixed int)
returns bigint immutable language sql set search_path='' as $$
  select least(amount,coalesce(fixed::bigint,round(amount::numeric*percentage/100)::bigint))
$$;

-- Only published products, never private promo codes or usage metrics.
create function public.shopmix_catalog()
returns table(id integer,slug text,name text,category text,photo text,currency text,
              cents integer,original_cents integer,minimum_cents integer)
language sql stable security definer set search_path='' as $$
  select p.id,p.slug,p.name,p.category,p.photo,p.currency,
    case when d.id is null then p.cents else
      (p.cents-shopmix_private.savings(p.cents,d.percent_off,d.fixed_cents))::integer end,
    case when d.id is not null then p.cents end, coalesce(d.minimum_cents,0)
  from public.products p left join public.cart_promotions d
    on d.product_id=p.id and p.currency='USD' and d.enabled
    and d.starts_at<=statement_timestamp() and d.expires_at>statement_timestamp()
    and (d.use_limit is null or d.used<d.use_limit)
  where p.published
$$;
revoke all on function public.shopmix_catalog() from public;
grant execute on function public.shopmix_catalog() to anon,authenticated;

create function public.shopmix_discounts(payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  op text := payload->>'op';
  target uuid := (payload->>'id')::uuid;
  row_data public.cart_promotions%rowtype;
  result jsonb;
begin
  if not exists(select 1 from shopmix_private.admins where user_id=auth.uid()) then
    raise insufficient_privilege using message='Admin access required';
  end if;
  if op='discounts' then
    select jsonb_agg(r order by r.enabled desc,r.starts_at desc,r.id) into result from (
      select d.*,d.xmin::text as version,p.name as product_name,
        case when not d.enabled then 'Paused'
             when d.expires_at<=now() then 'Expired'
             when d.use_limit<=d.used then 'Limit reached'
             when d.starts_at>now() then 'Scheduled'
             else 'Active' end as status
      from public.cart_promotions d left join public.products p on p.id=d.product_id
      order by d.enabled desc,d.starts_at desc,d.id limit 21 offset coalesce((payload->>'page')::int,0)*20
    ) r;
    return coalesce(result,'[]'::jsonb);
  end if;
  if op='deleteDiscount' then
    delete from public.cart_promotions where id=target and xmin::text=payload->>'version';
    if not found then raise sqlstate 'PT409'; end if;
    return jsonb_build_object('ok',true);
  end if;
  if op is distinct from 'saveDiscount' then raise invalid_parameter_value; end if;
  row_data.code := upper(btrim(payload->>'code'));
  row_data.product_id := (payload->>'product_id')::int;
  row_data.percent_off := (payload->>'percent_off')::int;
  row_data.fixed_cents := (payload->>'fixed_cents')::int;
  row_data.minimum_cents := (payload->>'minimum_cents')::int;
  row_data.starts_at := (payload->>'starts_at')::timestamptz;
  row_data.expires_at := (payload->>'expires_at')::timestamptz;
  row_data.use_limit := (payload->>'use_limit')::int;
  row_data.enabled := (payload->>'enabled')::boolean;
  if row_data.product_id is not null and not exists(
    select 1 from public.products where id=row_data.product_id and currency='USD'
  ) then raise invalid_parameter_value using message='USD product required'; end if;
  if target is null then
    insert into public.cart_promotions(code,product_id,percent_off,fixed_cents,minimum_cents,starts_at,expires_at,use_limit,enabled)
    values(row_data.code,row_data.product_id,row_data.percent_off,row_data.fixed_cents,row_data.minimum_cents,
           row_data.starts_at,row_data.expires_at,row_data.use_limit,row_data.enabled);
  else
    update public.cart_promotions set code=row_data.code,product_id=row_data.product_id,
      percent_off=row_data.percent_off,fixed_cents=row_data.fixed_cents,minimum_cents=row_data.minimum_cents,
      starts_at=row_data.starts_at,expires_at=row_data.expires_at,use_limit=row_data.use_limit,enabled=row_data.enabled
      where id=target and xmin::text=payload->>'version';
    if not found then raise sqlstate 'PT409'; end if;
  end if;
  return jsonb_build_object('ok',true);
end;
$$;
revoke all on function public.shopmix_discounts(jsonb) from public,anon,authenticated;
grant execute on function public.shopmix_discounts(jsonb) to authenticated;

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
 applied uuid[];
 promo_id uuid;
 consumed integer;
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
 -- Acquire promotion locks in a stable order before testing the remaining uses.
 if op='submit' then
   perform d.id from public.cart_promotions d
   where d.code=promo or d.product_id in (select product_id from public.cart_items where user_id=uid)
   order by d.id for update;
 end if;
 with lines as (
   select p.*,c.quantity,sum(coalesce(p.original_cents,p.cents)::bigint*c.quantity) over () as regular_total
   from public.shopmix_catalog() p join public.cart_items c on c.product_id=p.id
   where c.user_id=uid and p.currency='USD'
 ), priced as (
   select l.*,case when regular_total<minimum_cents then original_cents else cents end as unit_price
   from lines l
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'slug',p.slug,'name',p.name,
    'photo',p.photo,'category',p.category,'cents',p.unit_price,'currency',p.currency,'qty',p.quantity,
    'original_cents',case when p.original_cents>p.unit_price then p.original_cents end)
    order by p.id),'[]'::jsonb),
    coalesce(sum(p.unit_price::bigint*p.quantity),0),
    coalesce(array_agg(d.id) filter(where p.original_cents>p.unit_price),'{}'::uuid[])
 into result,subtotal,applied from priced p left join public.cart_promotions d on d.product_id=p.id;
 delivery := 0;
 if promo<>'' then
   select id,shopmix_private.savings(subtotal,percent_off,fixed_cents) into promo_id,discount
   from public.cart_promotions where code=promo and enabled and starts_at<=statement_timestamp()
     and expires_at>statement_timestamp() and minimum_cents<=subtotal and subtotal>0
     and (use_limit is null or used<use_limit);
   if not found or discount=0 then
     if op in ('quote','submit') then raise exception 'Invalid promotion'; end if;
     promo := '';
     discount := 0;
   else
     applied := array_append(applied,promo_id);
   end if;
 end if;
 result := jsonb_build_object('currency','USD','items',result,'subtotal',subtotal,'delivery',delivery,
   'discount',discount,'total',greatest(0,subtotal+delivery-discount),'code',promo);
 if op='submit' then
   if jsonb_array_length(result->'items')=0 or ((payload->'quote') - 'saved') is distinct from result then raise exception 'Cart changed'; end if;
   if coalesce(length(btrim(payload->>'recipient')),0) not between 2 and 120
     or coalesce(payload->>'phone','') !~ '^[+]?[0-9]{7,15}$'
     or coalesce(length(btrim(payload->>'address')),0) not between 5 and 400 then
     raise exception 'Check delivery details';
   end if;
   update public.cart_promotions set used=used+1
     where id=any(applied) and enabled and starts_at<=clock_timestamp() and expires_at>clock_timestamp()
       and (use_limit is null or used<use_limit);
   get diagnostics consumed = row_count;
   if consumed<>cardinality(applied) then raise exception 'Promotion changed'; end if;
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
