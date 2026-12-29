-- Narrow service-role RPC for the scheduled supplier sync.
-- It never changes a product's USD retail price or publishes a product.
create function public.shopmix_cj_auto_sync(payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  target integer;
  current_version text;
  qty integer;
  sourcing_cost integer;
  freight integer;
  freight_name text;
begin
  if coalesce(current_setting('request.jwt.claim.role',true),'') <> 'service_role' then
    raise insufficient_privilege using message='Service role required';
  end if;

  if payload->>'op'='list' then
    return coalesce((
      select jsonb_agg(jsonb_build_object(
        'product_id',v.product_id,'pid',v.pid,'vid',v.vid,'sku',v.sku,'variant',v.variant,
        'origin',v.origin,'zip',v.zip,'carrier',v.carrier,'stock',v.stock,
        'cost',v.cost,'shipping',v.shipping,'name',p.name,'category',p.category,
        'photo',p.photo,'cents',p.cents,'published',p.published,'version',p.xmin::text
      ) order by v.product_id)
      from shopmix_private.cj_variants v join public.products p on p.id=v.product_id
      where p.currency='USD'
    ),'[]'::jsonb);
  end if;

  if payload->>'op' <> 'sync' then raise invalid_parameter_value; end if;
  qty := (payload->>'stock')::integer;
  sourcing_cost := (payload->>'cost')::integer;
  freight := (payload->>'shipping')::integer;
  freight_name := payload->>'carrier';
  if qty is null or qty<0 or sourcing_cost is null or sourcing_cost<0 or freight is null or freight<0
      or length(coalesce(freight_name,'')) not between 1 and 200
      or length(coalesce(payload->>'vid','')) not between 1 and 200
      or payload->>'origin' !~ '^[A-Z]{2}$' then
    raise invalid_parameter_value using message='Invalid CJ sync snapshot';
  end if;

  select p.id,p.xmin::text into target,current_version
    from public.products p join shopmix_private.cj_variants v on v.product_id=p.id
    where v.vid=payload->>'vid' and v.origin=payload->>'origin' for update of p;
  if target is null or current_version is distinct from payload->>'version' then
    raise sqlstate 'PT409' using message='CJ product changed during sync';
  end if;

  update shopmix_private.cj_variants set stock=qty,cost=sourcing_cost,shipping=freight,
    carrier=freight_name,stock_checked_at=now(),quoted_at=now() where product_id=target;
  if qty=0 then
    update public.products set published=false where id=target and published;
  end if;
  return jsonb_build_object('id',target,'stock',qty);
end;
$$;
revoke all on function public.shopmix_cj_auto_sync(jsonb) from public,anon,authenticated;
grant execute on function public.shopmix_cj_auto_sync(jsonb) to service_role;
