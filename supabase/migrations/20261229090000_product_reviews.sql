create table shopmix_private.product_feedback (
 id bigint generated always as identity primary key,
 product_id integer not null references public.products(id) on delete cascade,
 author uuid not null references auth.users(id) on delete cascade,
 kind text not null check(kind in ('review','question','complaint','suggestion')),
 stars smallint,
 message text not null check(length(message)<=800),
 photo text check(length(photo)<=120000 and photo ~ '^/9j/[A-Za-z0-9+/]+=*$'),
 state text not null default 'pending' check(state in ('pending','published','hidden','resolved')),
 reply text not null default '' check(length(reply)<=800),
 created_at timestamptz not null default now(),
 check(case when kind='review' then stars is not null and stars between 1 and 5
   else stars is null and photo is null and length(trim(message))>0 end),
 check(state<>'published' or kind in ('review','question'))
);
create unique index one_product_review on shopmix_private.product_feedback(product_id,author) where kind='review';
create index feedback_feed on shopmix_private.product_feedback(product_id,state,kind,id desc);
create index feedback_author on shopmix_private.product_feedback(author,created_at);
create table shopmix_private.product_specs (
 product_id integer primary key references public.products(id) on delete cascade,
 specs text not null check(length(specs)<=1000)
);
alter table shopmix_private.product_feedback enable row level security;
alter table shopmix_private.product_specs enable row level security;
revoke all on shopmix_private.product_feedback,shopmix_private.product_specs from public,anon,authenticated;

create function public.shopmix_community(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 pid integer:=(payload->>'product')::integer;
 uid uuid:=auth.uid();
 op text:=payload->>'op';
 category text:=payload->>'kind';
 skip_rows integer:=least(999999,greatest(0,(payload->>'page')::integer));
begin
 if op in ('feedback','moderate','specs','saveSpecs') then
   if not exists(select 1 from shopmix_private.admins where user_id=uid) then raise insufficient_privilege; end if;
   if op='feedback' then
     return (select coalesce(jsonb_agg(r),'[]') from (
       select f.*,p.name,u.email from shopmix_private.product_feedback f join public.products p on p.id=f.product_id
       join auth.users u on u.id=f.author order by f.id desc limit 21 offset skip_rows*20) r);
   elsif op='moderate' then
     update shopmix_private.product_feedback set state=payload->>'state',reply=trim(coalesce(payload->>'reply',''))
       where id=(payload->>'id')::bigint;
     if not found then raise sqlstate 'PT409'; end if;
   elsif op='specs' then
     return (select coalesce(jsonb_agg(r),'[]') from (
       select p.id,p.name,s.specs from public.products p left join shopmix_private.product_specs s on s.product_id=p.id
       order by p.id limit 21 offset skip_rows*20) r);
   else
     insert into shopmix_private.product_specs values(pid,payload->>'specs')
       on conflict(product_id) do update set specs=excluded.specs;
   end if;
   return '{"ok":true}';
 end if;
 if not exists(select 1 from public.products where id=pid and published) then raise insufficient_privilege; end if;
 if op='read' then
   return jsonb_build_object(
    'specs',(select specs from shopmix_private.product_specs where product_id=pid),
    'counts',(select jsonb_agg((select count(*) from shopmix_private.product_feedback
      where product_id=pid and state='published' and stars=n) order by n desc) from generate_series(1,5) n),
    'questions',(select count(*) from shopmix_private.product_feedback where product_id=pid and kind='question' and state='published'),
    'posts',(select coalesce(jsonb_agg(r order by r.id desc),'[]') from (
      select f.id,f.message,f.stars,f.reply,f.photo,f.created_at,
       f.kind='review' and exists(select 1 from public.shopmix_orders o where o.user_id=f.author and o.status='Delivered'
         and o.details->'items' @> jsonb_build_array(jsonb_build_object('id',pid))) as verified
      from shopmix_private.product_feedback f where f.product_id=pid and f.state='published'
       and f.kind=category order by f.id desc limit 6 offset skip_rows*6) r));
 end if;
 if uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise insufficient_privilege; end if;
 if op='mine' then
   return (select coalesce(jsonb_agg(r),'[]') from (
     select kind,message,stars,state,reply,created_at from shopmix_private.product_feedback
     where author=uid and product_id=pid order by id desc limit 20) r);
 end if;
 if op='submit' then
   perform pg_advisory_xact_lock(hashtext(uid::text));
   if (select count(*) from shopmix_private.product_feedback where author=uid and created_at>now()-interval '1 hour')>=12
     then raise sqlstate 'PT429'; end if;
   insert into shopmix_private.product_feedback(product_id,author,kind,stars,message,photo)
     values(pid,uid,category,(payload->>'stars')::smallint,trim(coalesce(payload->>'message','')),payload->>'photo')
     on conflict(product_id,author) where kind='review' do update
     set stars=excluded.stars,message=excluded.message,photo=excluded.photo,state='pending',reply='',created_at=now();
   return '{"ok":true}';
 end if;
 raise insufficient_privilege;
end
$$;
revoke all on function public.shopmix_community(jsonb) from public;
grant execute on function public.shopmix_community(jsonb) to anon,authenticated;