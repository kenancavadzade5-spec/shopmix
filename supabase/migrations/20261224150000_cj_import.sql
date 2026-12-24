-- One store product per CJ variant. Never expose sourcing data via public.products.
create table shopmix_private.cj_variants (
  product_id integer primary key references public.products(id) on delete cascade,
  pid text not null, vid text unique not null, sku text not null, variant text not null,
  origin text not null check (origin ~ '^[A-Z]{2}$'),
  zip text not null check (zip ~ '^[0-9]{5}$'),
  carrier text not null check (length(carrier) between 1 and 200),
  stock integer not null check (stock>=0),
  cost integer not null check (cost>=0),
  shipping integer not null check (shipping>=0),
  stock_checked_at timestamptz not null default now(),
  quoted_at timestamptz not null default now()
);
alter table shopmix_private.cj_variants enable row level security;
revoke all on shopmix_private.cj_variants from public,anon,authenticated;

-- Fresh installs replay cj_us_rates before cj_import.
do $$ begin
  if to_regclass('shopmix_private.cj_us_rates') is not null then
    alter table shopmix_private.cj_us_rates add constraint cj_us_rates_vid_fkey
      foreign key(vid) references shopmix_private.cj_variants(vid) on delete cascade;
  end if;
end $$;

create function public.shopmix_cj(payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  target integer;
  current_version text;
  result jsonb;
  qty integer;
begin
  if not exists(select 1 from shopmix_private.admins where user_id=auth.uid()) then
    raise insufficient_privilege using message='Admin access required';
  end if;
  if payload->>'op'='list' then
    select jsonb_agg(row_data order by row_data.product_id desc) into result from (
      select v.*,p.name,p.category,p.cents,p.photo,p.published,p.xmin::text as version,
        p.cents::bigint-v.cost-v.shipping as profit
      from shopmix_private.cj_variants v join public.products p on p.id=v.product_id
      order by v.product_id desc limit 21 offset coalesce((payload->>'page')::int,0)*20
    ) row_data;
    return coalesce(result,'[]'::jsonb);
  end if;
  if payload->>'op' in ('sync','unpublish') then
    select p.id into target from public.products p join shopmix_private.cj_variants v on p.id=v.product_id
      where v.vid=payload->>'vid' and v.origin=payload->>'origin'
        and p.xmin::text=payload->>'version' for update of p;
    if target is null then raise sqlstate 'PT409' using message='Refresh the imported variant'; end if;
    if payload->>'op'='sync' then
      qty := (payload->>'stock')::integer;
      update shopmix_private.cj_variants set stock=qty,stock_checked_at=now() where product_id=target;
    end if;
    update public.products set published=case when qty>0 then published else false end where id=target;
    return jsonb_build_object('id',target);
  end if;
  if payload->>'op' is distinct from 'save' then raise invalid_parameter_value; end if;
  qty := (payload->>'stock')::integer;
  if not coalesce(length(btrim(payload->>'name')) between 1 and 160
    and length(btrim(payload->>'category')) between 1 and 80
    and length(payload->>'vid') between 1 and 200
    and length(payload->>'photo')<=1410 and (payload->>'photo') ~ '^cj-image/[A-Za-z0-9_-]+$'
    and (payload->>'cents')::int>0 and qty>0
    and jsonb_typeof(payload->'published')='boolean',false)
  then raise invalid_parameter_value; end if;

  select p.id,p.xmin::text into target,current_version
    from public.products p join shopmix_private.cj_variants v on v.product_id=p.id
    where v.vid=payload->>'vid' for update of p;
  if current_version is distinct from payload->>'version' then
    raise sqlstate 'PT409' using message='Refresh the imported variant';
  end if;
  if target is null then
    insert into public.products(slug,name,category,cents,currency,photo,published)
      values('cj-'||gen_random_uuid(),btrim(payload->>'name'),btrim(payload->>'category'),
        (payload->>'cents')::int,'USD',payload->>'photo',(payload->>'published')::boolean)
      returning id into target;
  else
    update public.products set name=btrim(payload->>'name'),category=btrim(payload->>'category'),
      cents=(payload->>'cents')::int,photo=payload->>'photo',published=(payload->>'published')::boolean
      where id=target;
  end if;
  insert into shopmix_private.cj_variants(product_id,pid,vid,sku,variant,origin,zip,carrier,stock,cost,shipping)
    values(target,payload->>'pid',payload->>'vid',payload->>'sku',payload->>'variant',
      payload->>'origin',payload->>'zip',payload->>'carrier',qty,(payload->>'cost')::int,(payload->>'shipping')::int)
    on conflict(product_id) do update set sku=excluded.sku,variant=excluded.variant,origin=excluded.origin,
      zip=excluded.zip,carrier=excluded.carrier,stock=excluded.stock,cost=excluded.cost,
      shipping=excluded.shipping,stock_checked_at=now(),quoted_at=now();
  return jsonb_build_object('id',target);
end;
$$;
revoke all on function public.shopmix_cj(jsonb) from public,anon,authenticated;
grant execute on function public.shopmix_cj(jsonb) to authenticated;

-- Reject quantities above the last confirmed inventory. An unpaid request is not a reservation.
create function shopmix_private.check_cj_stock() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='cart_items' then
    if exists(select 1 from shopmix_private.cj_variants v
      where v.product_id=new.product_id and v.stock<new.quantity)
    then raise exception 'Insufficient inventory'; end if;
  else
    if exists(select 1 from jsonb_array_elements(new.details->'items') line
      join shopmix_private.cj_variants v on v.product_id=(line->>'id')::int
      where v.stock<(line->>'qty')::int)
    then raise exception 'Insufficient inventory'; end if;
  end if;
  return new;
end;
$$;
revoke all on function shopmix_private.check_cj_stock() from public,anon,authenticated;
create trigger cj_cart_stock before insert or update on public.cart_items
  for each row execute function shopmix_private.check_cj_stock();
create trigger cj_order_stock before insert on public.shopmix_orders
  for each row execute function shopmix_private.check_cj_stock();
