-- Internal one-unit estimates only. The store never exposes landed costs.
create table shopmix_private.cj_us_rates (
  vid text not null,
  origin text not null check (origin ~ '^[A-Z]{2}$'),
  zip text not null check (zip ~ '^[0-9]{5}$'),
  carrier text not null check (length(carrier) between 1 and 200),
  shipping integer not null check (shipping >= 0),
  days text,
  quoted_at timestamptz not null default now(),
  primary key (vid,origin,zip)
);
-- The hosted project already had cj_import. On a fresh install it runs later.
do $$ begin
  if to_regclass('shopmix_private.cj_variants') is not null then
    alter table shopmix_private.cj_us_rates add constraint cj_us_rates_vid_fkey
      foreign key(vid) references shopmix_private.cj_variants(vid) on delete cascade;
  end if;
end $$;
alter table shopmix_private.cj_us_rates enable row level security;
revoke all on shopmix_private.cj_us_rates from public,anon,authenticated;

create function public.shopmix_cj_rates(payload jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select 1 from shopmix_private.admins where user_id=auth.uid()) then
    raise insufficient_privilege using message='Admin access required';
  end if;
  return coalesce((select jsonb_agg(to_jsonb(r) order by r.shipping desc,r.zip)
    from shopmix_private.cj_us_rates r join shopmix_private.cj_variants v
      on r.vid=v.vid and r.origin=v.origin
    where r.vid=payload->>'vid'),'[]'::jsonb);
end;
$$;
revoke all on function public.shopmix_cj_rates(jsonb) from public,anon,authenticated;
grant execute on function public.shopmix_cj_rates(jsonb) to authenticated;
