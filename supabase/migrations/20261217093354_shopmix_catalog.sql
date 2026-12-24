create table public.products(id integer primary key,slug text unique not null,name text not null, category text not null,cents integer not null check(cents>0),photo text not null,published boolean not null default false);
alter table public.products enable row level security;
revoke all on public.products from public,anon,authenticated;
grant select on public.products to anon,authenticated;
create policy visible on public.products for select to anon,authenticated using (published);
insert into public.products values
(1,'sony-wh-ch720n','Sony WH-CH720N','Electronics',15900,'7e6e989d3caf3475.png',true),
(2,'nike-air-force-1','Nike Air Force 1','Fashion',14900,'fbecd737cf7a8d96.png',true),
(3,'delonghi-magnifica-s','De’Longhi Magnifica S','Home & Kitchen',79900,'b21959f78b116162.png',true),
(4,'the-ordinary-30-ml','The Ordinary 30 ml','Beauty',2390,'7e14fdfbd3937788.png',true),
(5,'apple-watch-se','Apple Watch SE','Accessories',49900,'a1546012b272234d.png',true),
(6,'amazon-echo-dot','Amazon Echo Dot','Electronics',9900,'00773715a7a2c17e.png',true),
(7,'philips-blender','Philips Blender','Home & Kitchen',16900,'f2760a063c3f65aa.png',true),
(8,'bedding-set','Bedding set','Home & Kitchen',7900,'a68e34acda604d14.png',true),
(9,'zara-red-vanilla','Zara Red Vanilla','Beauty',4990,'bbd1edbce0d4307e.png',true),
(10,'xiaomi-air-fryer','Xiaomi Air Fryer','Home & Kitchen',20900,'ff134486af67a462.png',true);