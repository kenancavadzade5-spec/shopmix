-- Transactional outbox. No backfill, no network calls, no secrets in Postgres.
create table shopmix_private.order_emails (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.shopmix_orders(id) on delete cascade,
  event text not null check (event in ('received','confirmed','shipped','delivered','cancelled')),
  unique(order_id,event),
  snapshot jsonb,
  created_at timestamptz not null default clock_timestamp(),
  available_at timestamptz not null default clock_timestamp(),
  first_attempt timestamptz,
  attempts integer not null default 0,
  lease uuid,
  sent_at timestamptz,
  provider_id text,
  failed_at timestamptz,
  last_error text
);
alter table shopmix_private.order_emails enable row level security;
revoke all on shopmix_private.order_emails from public,anon,authenticated;
create index order_emails_ready on shopmix_private.order_emails(available_at,id)
  where sent_at is null and failed_at is null;
create index order_emails_sequence on shopmix_private.order_emails(order_id,id)
  where sent_at is null and failed_at is null;

create function shopmix_private.queue_order_email() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  kind text;
  destination text;
begin
  if tg_op='INSERT' then
    kind := 'received';
  else
    if old.status is not distinct from new.status then return new; end if;
    kind := case new.status
      when 'Confirmed' then 'confirmed'
      when 'Shipped' then 'shipped'
      when 'Delivered' then 'delivered'
      when 'Cancelled' then 'cancelled'
    end;
  end if;
  if kind is null then return new; end if;

  select u.email into destination from auth.users u
    where u.id=new.user_id and u.email_confirmed_at is not null and u.email<>'';
  if destination is null then return new; end if;

  insert into shopmix_private.order_emails(order_id,event,snapshot)
    values(new.id,kind,jsonb_build_object('email',destination,'recipient',new.recipient,
      'ordered_at',new.created_at,'details',new.details))
    on conflict(order_id,event) do nothing;
  return new;
end;
$$;
revoke all on function shopmix_private.queue_order_email() from public,anon,authenticated;
create trigger shopmix_order_email after insert or update of status on public.shopmix_orders
  for each row execute function shopmix_private.queue_order_email();

create function public.shopmix_claim_email() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  job shopmix_private.order_emails%rowtype;
begin
  -- Never retry an uncertain send beyond Resend's 24-hour deduplication window.
  update shopmix_private.order_emails set failed_at=now(),lease=null,last_error='retry_window_closed',snapshot=null
    where sent_at is null and failed_at is null and available_at<=now()
    and (first_attempt<=now()-interval '23 hours' or attempts>=8);

  select * into job from shopmix_private.order_emails q
    where q.sent_at is null and q.failed_at is null and q.available_at<=now()
      and not exists (select 1 from shopmix_private.order_emails prior
        where prior.order_id=q.order_id and prior.id<q.id and prior.sent_at is null and prior.failed_at is null)
    order by q.available_at,q.id limit 1 for update of q skip locked;
  if not found then return null; end if;

  -- Do not forward an old order to a changed or unverified mailbox.
  if not exists(select 1 from public.shopmix_orders o join auth.users u on u.id=o.user_id
    where o.id=job.order_id and u.email_confirmed_at is not null and u.email=job.snapshot->>'email')
  then
    update shopmix_private.order_emails set failed_at=now(),lease=null,last_error='recipient_changed',snapshot=null
      where id=job.id;
    return null;
  end if;

  update shopmix_private.order_emails set lease=gen_random_uuid(),available_at=now()+interval '2 minutes',
    first_attempt=coalesce(first_attempt,now()),attempts=attempts+1
    where id=job.id returning * into job;
  return jsonb_build_object('lease',job.lease,'order_id',job.order_id,'event',job.event,
    'snapshot',job.snapshot,'expires_at',job.available_at);
end;
$$;

create function public.shopmix_finish_email(ticket uuid, provider text, failure text, retry boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if ticket is null or (provider is null)=(failure is null) or retry is null then
    raise invalid_parameter_value;
  end if;
  update shopmix_private.order_emails set
    sent_at=case when provider is not null then now() end,
    provider_id=provider,lease=null,last_error=failure,
    failed_at=case when failure is not null and (not retry or attempts>=8) then now() end,
    available_at=now()+interval '1 minute'*(1 << (attempts-1)),
    snapshot=case when failure is not null and retry and attempts<8 then snapshot end
    where lease=ticket and sent_at is null and failed_at is null;
  return found;
end;
$$;
create unique index order_emails_lease on shopmix_private.order_emails(lease) where lease is not null;
revoke all on function public.shopmix_claim_email() from public,anon,authenticated;
revoke all on function public.shopmix_finish_email(uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function public.shopmix_claim_email() to service_role;
grant execute on function public.shopmix_finish_email(uuid,text,text,boolean) to service_role;
