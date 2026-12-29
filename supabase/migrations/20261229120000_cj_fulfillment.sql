-- Test records are never orders. The live queue is populated only by a future
-- trusted payment verifier, in the transaction that records verified settlement.
create table shopmix_private.cj_tests (
 id uuid primary key, owner_id uuid not null references auth.users on delete cascade,
 revision int not null default 1, result jsonb not null, updated timestamptz not null default now()
);
create table shopmix_private.cj_dispatch_config (
 singleton boolean primary key default true check(singleton),
 automatic boolean not null default false
);
insert into shopmix_private.cj_dispatch_config default values;
alter table shopmix_private.cj_dispatch_config enable row level security;
revoke all on shopmix_private.cj_dispatch_config from public,anon,authenticated,service_role;
create table shopmix_private.cj_dispatch (
 id uuid primary key references public.shopmix_orders(id) on delete cascade,
 payment_ref text not null unique check(length(trim(payment_ref))>0),
 verified_at timestamptz not null,
 amount bigint not null check(amount>0), currency text not null check(currency='USD'),
 destination jsonb not null, lines jsonb not null, shipping integer not null check(shipping>=0),
 state text not null default 'waiting' check(state in
 ('waiting','approved','checking','sending','uncertain','created','shipped','delivered','failed','cancelled','reconcile')),
 cj text unique, candidate text, tracking text, provider_status text,
 lease uuid, updated timestamptz not null default now(), due timestamptz not null default now(),
 error_code text, attempts integer not null default 0
);
create table shopmix_private.cj_events(
 seq bigint generated always as identity primary key, id uuid not null,
 mode text not null, code text not null, happened timestamptz not null default now()
);
create index cj_due on shopmix_private.cj_dispatch(due,state);
create index cj_test_owner on shopmix_private.cj_tests(owner_id,updated desc);
alter table shopmix_private.cj_tests enable row level security;
alter table shopmix_private.cj_dispatch enable row level security;
alter table shopmix_private.cj_events enable row level security;
revoke all on shopmix_private.cj_tests,shopmix_private.cj_dispatch,shopmix_private.cj_events from public,anon,authenticated,service_role;

create function public.shopmix_fulfillment(payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 op text:=payload->>'op';
 target uuid:=(payload->>'id')::uuid;
 uid uuid:=auth.uid();
 held boolean:=exists(select 1 from pg_catalog.pg_trigger where tgrelid='public.shopmix_orders'::regclass and tgname='shopmix_checkout_hold');
 t shopmix_private.cj_tests;
 data jsonb:=payload->'result';
begin
 if not exists(select 1 from shopmix_private.admins where user_id=uid) then raise insufficient_privilege; end if;
 if op='fulfillment' then
   return jsonb_build_object('held',held,'automatic',(select automatic from shopmix_private.cj_dispatch_config),
    'tests',(select coalesce(jsonb_agg(r),'[]') from
      (select id,revision,result,updated from shopmix_private.cj_tests where owner_id=uid order by updated desc limit 20) r),
    'live',(select coalesce(jsonb_agg(r),'[]') from
      (select id,state,cj,tracking,provider_status,attempts,error_code,updated from shopmix_private.cj_dispatch
       order by (state in ('waiting','failed','uncertain')) desc,updated desc limit 21 offset 20*greatest(0,(payload->>'page')::int)) r),
    'events',(select coalesce(jsonb_agg(r),'[]') from
      (select id,mode,code,happened from shopmix_private.cj_events order by seq desc limit 50) r));
 elsif op='readTest' then
   select * into t from shopmix_private.cj_tests where id=target and owner_id=uid;
   if not found then raise sqlstate 'PT404'; end if;
   return jsonb_build_object('revision',t.revision,'result',t.result);
 elsif op='saveTest' then
   if data->>'id' is distinct from target::text or length(data::text)>3500 or
      jsonb_typeof(data->'sku') is distinct from 'string' or jsonb_typeof(data->'qty') is distinct from 'number' or
      jsonb_typeof(data->'scenario') is distinct from 'string' or jsonb_typeof(data->'state') is distinct from 'string' or
      (data->>'cj' is not null and jsonb_typeof(data->'cj')<>'string') or
      jsonb_typeof(data->'events') is distinct from 'array' then raise sqlstate 'PT400'; end if;
   if (payload->>'revision')::int=0 then
     insert into shopmix_private.cj_tests(id,owner_id,result) values(target,uid,data)
       on conflict do nothing;
   else
     update shopmix_private.cj_tests set revision=revision+1,result=data,updated=now()
       where id=target and owner_id=uid and revision=(payload->>'revision')::int and result->>'state'<>'delivered';
   end if;
   if not found then raise sqlstate 'PT409'; end if;
   insert into shopmix_private.cj_events(id,mode,code)
     select target,'Test',left(e->>'code',64) from jsonb_array_elements(data->'events') e;
 elsif op='cjStrategy' then
   if held or jsonb_typeof(payload->'automatic') is distinct from 'boolean' then raise insufficient_privilege; end if;
   update shopmix_private.cj_dispatch_config set automatic=(payload->>'automatic')::boolean;
   insert into shopmix_private.cj_events(id,mode,code) values(uid,'Live',case when (payload->>'automatic')::boolean then 'automatic_enabled' else 'manual_enabled' end);
 elsif op='cjApprove' then
   if held then raise insufficient_privilege; end if;
   update shopmix_private.cj_dispatch set state='approved',due=now(),updated=now()
     where id=target and state in ('waiting','failed') and cj is null;
   if not found then raise sqlstate 'PT409'; end if;
   insert into shopmix_private.cj_events(id,mode,code) values(target,'Live','manual_approval');
 elsif op='cjReconcile' then
   if coalesce(payload->>'candidate','') !~ '^[A-Za-z0-9_-]{1,100}$' then raise sqlstate 'PT400'; end if;
   update shopmix_private.cj_dispatch set state='reconcile',candidate=payload->>'candidate',due=now(),updated=now()
     where id=target and state='uncertain' and cj is null;
   if not found then raise sqlstate 'PT409'; end if;
 else raise insufficient_privilege;
 end if;
 return '{"ok":true}';
end $$;
revoke all on function public.shopmix_fulfillment(jsonb) from public,anon;
grant execute on function public.shopmix_fulfillment(jsonb) to authenticated;

create function public.shopmix_dispatch_worker(payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 op text:=payload->>'op';
 j shopmix_private.cj_dispatch;
 o public.shopmix_orders;
 action text;
 live_open boolean:=not exists(select 1 from pg_catalog.pg_trigger where tgrelid='public.shopmix_orders'::regclass and tgname='shopmix_checkout_hold');
 target uuid:=(payload->>'id')::uuid;
 code text;
begin
 if current_setting('role',true) is distinct from 'service_role' then raise insufficient_privilege; end if;
 if op='take' then
   with lost as (
     update shopmix_private.cj_dispatch set state='uncertain',error_code='lost_response',lease=null,updated=now()
       where state='sending' and due<=now() returning id)
     insert into shopmix_private.cj_events(id,mode,code) select id,'Live','lost_response' from lost;
   select * into j from shopmix_private.cj_dispatch where due<=now() and (
     state in ('created','shipped','reconcile') or
     (live_open and (state in ('approved','checking') or (state='waiting' and payload->>'automatic'='true'
       and (select automatic from shopmix_private.cj_dispatch_config)))))
     order by due,id limit 1 for update skip locked;
   if not found then return '{"action":"idle"}'; end if;
   action:=case when j.state='reconcile' then 'reconcile' when j.cj is not null then 'track' else 'create' end;
   update shopmix_private.cj_dispatch set state=case when action='create' then 'checking' else state end,
     lease=gen_random_uuid(),attempts=attempts+1,due=now()+interval '5 minutes',updated=now()
     where id=j.id returning * into j;
   if action<>'create' then return jsonb_build_object('action',action,'id',j.id,'lease',j.lease,'cj',coalesce(j.cj,j.candidate)); end if;
   select * into strict o from public.shopmix_orders where id=j.id;
   return jsonb_build_object('action',action,'id',j.id,'lease',j.lease,'address',j.destination,'lines',j.lines,'shipping',j.shipping,
     'checkoutOpen',live_open,'paymentVerified',j.verified_at<=now(),'paymentStatus','success',
     'orderId',j.id,'paymentAmountCents',j.amount,'paymentCurrency',j.currency,
     'orderAmountCents',o.details->'total','orderCurrency',o.details->>'currency');
 end if;
 select * into j from shopmix_private.cj_dispatch where id=target and lease=(payload->>'lease')::uuid
   and due>now() for update;
 if not found then raise sqlstate 'PT409'; end if;
 if op='claim' and j.state='checking' then
   select * into strict o from public.shopmix_orders where id=j.id for update;
   if not live_open or j.verified_at>now() or j.cj is not null or
      o.status not in ('Confirmed','Processing') or (o.details->>'total')::bigint is distinct from j.amount or
      o.details->>'currency' is distinct from j.currency or
      o.recipient is distinct from j.destination->>'name' or o.phone is distinct from j.destination->>'phone' or
      o.address is distinct from j.destination->>'street' or
      jsonb_array_length(o.details->'items') is distinct from jsonb_array_length(j.lines) or
      exists(select 1 from jsonb_array_elements(j.lines) l where
        not coalesce(o.details->'items' @> jsonb_build_array(jsonb_build_object('id',l->'id','qty',l->'qty')),false)
        or not exists(select 1 from shopmix_private.cj_variants v where v.product_id=(l->>'id')::int
          and v.sku=l->>'sku' and v.vid=l->>'vid' and v.pid=l->>'pid' and v.origin=l->>'origin' and v.carrier=l->>'carrier'))
      then raise sqlstate 'PT409'; end if;
   update shopmix_private.cj_dispatch set state='sending',updated=now() where id=target;
   code:='sending';
 elsif op='created' and j.state in ('sending','reconcile') and payload->>'cj' ~ '^[A-Za-z0-9_-]{1,100}$' then
   update shopmix_private.cj_dispatch set cj=payload->>'cj',state='created',lease=null,error_code=null,updated=now(),due=now()
     where id=target;
   code:='created';
 elsif op='track' and j.state in ('created','shipped') and payload->>'state' in ('created','shipped','delivered','cancelled') then
   code:=payload->>'state';
   if j.state='shipped' and code='created' then code:='shipped'; end if;
   update shopmix_private.cj_dispatch set state=code,tracking=coalesce(nullif(payload->>'tracking',''),tracking),
     provider_status=payload->>'status',updated=now(),due=now()+interval '30 minutes',lease=null,error_code=null
     where id=target returning * into j;
   update public.shopmix_orders set
     details=jsonb_set(details,'{tracking}',jsonb_strip_nulls(jsonb_build_object('carrier',j.lines->0->>'carrier',
       'number',j.tracking,'status',j.provider_status))),
     status=case when code='delivered' then 'Delivered' when code='shipped' and status<>'Out for delivery' then 'Shipped'
       when code='created' and status='Confirmed' then 'Processing' else status end
     where id=target and status not in ('Cancelled','Returned','Delivered');
 elsif op='error' then
   code:=left(payload->>'code',64);
   update shopmix_private.cj_dispatch set error_code=code,lease=null,updated=now(),due=now()+interval '10 minutes',
     state=case when state in ('sending','reconcile') then 'uncertain' when state='checking' then 'failed' else state end
     where id=target;
 else raise sqlstate 'PT409';
 end if;
 insert into shopmix_private.cj_events(id,mode,code) values(target,'Live',code);
 return '{"ok":true}';
end $$;
revoke all on function public.shopmix_dispatch_worker(jsonb) from public,anon,authenticated;
grant execute on function public.shopmix_dispatch_worker(jsonb) to service_role;
