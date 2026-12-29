create table shopmix_private.ai_usage (
  scope text primary key, enabled boolean not null default true,
  daily_limit integer not null default 200 check(daily_limit between 1 and 10000),
  day date not null, used integer not null default 0, total bigint not null default 0
);
create table shopmix_private.ai_rate (
  scope text not null, visitor text not null, bucket bigint not null, hits integer not null,
  primary key(scope,visitor)
);
alter table shopmix_private.ai_usage enable row level security;
alter table shopmix_private.ai_rate enable row level security;
revoke all on shopmix_private.ai_usage,shopmix_private.ai_rate from public,anon,authenticated;

create function public.shopmix_ai(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  s text:=payload->>'scope';
  op text:=payload->>'op';
  today date:=(now() at time zone 'UTC')::date;
  minute_id bigint:=floor(extract(epoch from now())/60);
  cfg shopmix_private.ai_usage;
  n integer;
begin
  if s not in ('preview','production','development') or s is null then raise exception 'invalid scope'; end if;
  if op='stock' then
    return coalesce((select jsonb_object_agg(v.product_id,v.stock>0)
      from shopmix_private.cj_variants v join public.products p on p.id=v.product_id
      where p.published and v.stock_checked_at>now()-interval '24 hours'),'{}'::jsonb);
  end if;
  insert into shopmix_private.ai_usage(scope,day) values(s,today) on conflict do nothing;
  select * into cfg from shopmix_private.ai_usage where scope=s for update;
  if cfg.day<>today then
    update shopmix_private.ai_usage set day=today,used=0 where scope=s returning * into cfg;
    delete from shopmix_private.ai_rate where scope=s and bucket<minute_id;
  end if;
  if op='save' then
    update shopmix_private.ai_usage set enabled=(payload->>'enabled')::boolean,
      daily_limit=(payload->>'limit')::integer where scope=s returning * into cfg;
  elsif op='claim' then
    if not cfg.enabled then return '{"status":403}'; end if;
    if cfg.used>=cfg.daily_limit then return '{"status":429}'; end if;
    insert into shopmix_private.ai_rate as r values(s,payload->>'visitor',minute_id,1)
      on conflict(scope,visitor) do update set hits=case when r.bucket=minute_id then r.hits+1 else 1 end,bucket=minute_id
      returning hits into n;
    if n>8 then return '{"status":429}'; end if;
    update shopmix_private.ai_usage set used=used+1,total=total+1 where scope=s returning * into cfg;
  end if;
  return jsonb_build_object('enabled',cfg.enabled,'limit',cfg.daily_limit,'used',cfg.used,'total',cfg.total);
end $$;
revoke all on function public.shopmix_ai(jsonb) from public,anon,authenticated;
grant execute on function public.shopmix_ai(jsonb) to service_role;
