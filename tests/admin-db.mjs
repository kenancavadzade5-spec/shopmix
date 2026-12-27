// Run only against a fresh in-memory PostgreSQL instance, never a configured project.
import {readFileSync, readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
const {PGlite} = createRequire(resolve(process.argv[2] || '.', 'package.json'))('@electric-sql/pglite')
const db = new PGlite()
const admin = '00000000-0000-4000-8000-000000000001'
const member = '00000000-0000-4000-8000-000000000002'
const migrations = new URL('../supabase/migrations/',import.meta.url)
await db.exec(`
  create role anon;
  create role authenticated;
  create role service_role;
  create schema auth;
  grant usage on schema auth to authenticated;
  create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz default now(),
    last_sign_in_at timestamptz, raw_app_meta_data jsonb);
  create function auth.uid() returns uuid language sql as
    $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
  insert into auth.users(id,email) values ('${admin}','admin@example.test'), ('${member}','member@example.test');
`)
const files=readdirSync(migrations).filter(f=>f.endsWith('.sql')).sort()
const hold=files.find(f=>f.endsWith('_checkout_hold.sql'))
assert.ok(hold)
// Exercise the underlying order lifecycle on fixtures before installing the launch hold.
for (const file of files.filter(f=>f!==hold)) {
  await db.exec(readFileSync(new URL(file,migrations),'utf8'))
}
await db.exec(`
  insert into shopmix_private.admins values ('${admin}');
  insert into public.profiles(user_id) values ('${member}');
  insert into public.shopmix_orders(user_id,details,recipient,phone,address)
    values ('${member}','{"total":100}', 'Test', '12345678', 'Local');
`)
await db.exec(`begin;
  update public.products set published=false,description='Private draft' where id=1;
  update public.products set seo_title='Public title' where id=2;
  set local role anon;`)
const storefront=await db.query('select * from public.shopmix_storefront()')
assert.ok(!storefront.rows.some(p=>p.id===1))
assert.equal(storefront.rows.find(p=>p.id===2).seo_title,'Public title')
await db.exec('rollback')
const call = async payload => (await db.query('select public.shopmix_admin($1::jsonb) as data',[JSON.stringify(payload)])).rows[0].data
await db.exec('set role anon')
await assert.rejects(call({op:'dashboard'}),{code:'42501'})
await db.exec(`set role authenticated; set test.uid='${member}'`)
assert.deepEqual((await db.query(`select
  has_schema_privilege('authenticated','shopmix_private','USAGE') as usage_ok,
  has_schema_privilege('authenticated','shopmix_private','CREATE') as can_create,
  has_schema_privilege('anon','shopmix_private','USAGE') as guest`)).rows[0],
  {usage_ok:true,can_create:false,guest:false})
await assert.rejects(db.query('select * from shopmix_private.admins'),{code:'42501'})
await assert.rejects(db.query('select public.delete_own_shopmix_account()'),/Fresh Google sign-in required/)
await db.exec(`reset role; begin;
  update auth.users set last_sign_in_at=now(),raw_app_meta_data='{"provider":"google"}' where id='${member}';
  set role authenticated; select public.delete_own_shopmix_account(); reset role`)
assert.deepEqual((await db.query('select id from auth.users')).rows,[{id:admin}])
await db.exec('rollback; set role authenticated')
console.log('PASS: private schema isolation and fresh Google account deletion')
for (const op of ['check','dashboard','products','customers','orders','create','update','delete','status']) {
  await assert.rejects(call({op,user_id:admin}),{code:'42501'})
}
await assert.rejects(db.exec(`insert into shopmix_private.admins values ('${member}')`),{code:'42501'})
await db.exec(`set test.uid='${admin}'`)
await db.exec('insert into public.wishlist_items(product_id) values(1)')
await db.exec("set test.uid='"+member+"'")
assert.equal((await db.query('delete from public.wishlist_items returning product_id')).rows.length,0)
assert.equal((await db.query('select * from public.wishlist_items')).rows.length,0)
await db.exec("set test.uid='"+admin+"'")
assert.equal((await db.query('delete from public.wishlist_items returning product_id')).rows.length,1)
console.log('PASS: wishlist ownership across two users')
assert.equal((await call({op:'dashboard'})).pending,1)
assert.equal((await call({op:'customers'}))[0].orders,1)
const product={op:'create',slug:'new-item',name:'Item',currency:'USD',cents:1234,photo:'sample.png',category:'Home',published:true}
await assert.rejects(call({...product,cents:-1}),{code:'22023'})
const {product_id} = await call(product)
const [item]=await call({op:'products'})
assert.equal(item.id,product_id)
await call({...item,op:'update',cents:999})
await assert.rejects(call({...item,op:'delete'}),{code:'PT409'})
const [updated]=await call({op:'products'})
assert.equal(updated.cents,999)
await call({...updated,op:'delete'})
assert.equal((await call({op:'products'})).length,10)
const [order]=await call({op:'orders'})
await assert.rejects(call({...order,op:'status',status:'Paid'}),{code:'22023'})
await call({...order,op:'status',status:'Processing'})
assert.equal((await call({op:'orders'}))[0].status,'Processing')
await assert.rejects(call({...order,op:'status',status:'Shipped'}),{code:'PT409'})
for(const status of ['Shipped','Out for delivery','Delivered','Returned','Pending confirmation','Confirmed','Cancelled']){
  const [current]=await call({op:'orders'})
  await call({...current,op:'status',status})
  assert.equal((await call({op:'orders'}))[0].status,status)
}
// The USD migration must leave the original catalog and untagged orders in AZN.
assert.equal((await call({op:'dashboard'})).recent[0].currency,'AZN')
assert.deepEqual((await call({op:'orders'}))[0].details,{total:100})
const legacy=(await call({op:'products'})).find(p=>p.id===1)
assert.equal(legacy.currency,'AZN')
assert.equal(legacy.cents,15900)
const {currency,cents,...metadata}=legacy
await call({...metadata,op:'update',name:'New name'})
const unchanged=(await call({op:'products'})).find(p=>p.id===1)
assert.equal(unchanged.currency,'AZN')
assert.equal(unchanged.cents,15900)
await assert.rejects(call({...product,currency:'AZN'}),{code:'22023'})
await assert.rejects(call({...product,currency:undefined}),{code:'22023'})
await call({...unchanged,op:'update',currency:'USD',cents:1295})
await db.exec("reset role; insert into public.cart_promotions values ('SAVE',15,now()+interval '1 day'); set role authenticated")
const cart=async payload=>(await db.query('select public.shopmix_cart($1::jsonb) as data',[JSON.stringify(payload)])).rows[0].data
await assert.rejects(cart({op:'add',id:2,qty:1}),/Unavailable product/)
const quote=await cart({op:'merge',items:{1:3,2:1},code:'SAVE',cents:1,currency:'AZN'})
assert.equal(quote.items.length,1)
assert.equal(quote.saved[0].currency,'AZN')
assert.equal(quote.currency,'USD')
assert.equal(quote.items[0].currency,'USD')
assert.equal(quote.subtotal,3885)
assert.equal(quote.discount,583)
assert.equal(quote.delivery,0)
assert.equal(quote.total,3302)
const submit={op:'submit',code:'SAVE',recipient:'Local Test',phone:'12345678',address:'Local address',quote}
for (const patch of [{total:1},{currency:'AZN'},{delivery:999},{items:[]}]) {
  await assert.rejects(cart({...submit,quote:{...quote,...patch}}),/Cart changed/)
}
const [current]=(await call({op:'products'})).filter(p=>p.id===1)
await call({...current,op:'update',cents:1600})
await assert.rejects(cart(submit),/Cart changed/)
const fresh=await cart({op:'quote',code:'SAVE'})
await cart({...submit,quote:fresh})
const [placed]=await cart({op:'history'})
assert.equal(placed.details.currency,'USD')
assert.equal(placed.details.total,4080)
assert.equal(placed.details.saved,undefined)
assert.equal((await cart({op:'read'})).saved[0].id,2)
console.log('PASS: legacy AZN, USD snapshots, mixed carts, rounding, stale and altered prices')
const cj=async payload=>(await db.query('select public.shopmix_cj($1::jsonb) as data',[JSON.stringify(payload)])).rows[0].data
await db.exec("set test.uid='"+member+"'")
assert.deepEqual((await cart({op:'history'})).map(o=>o.details),[{total:100}])
assert.deepEqual((await cart({op:'read'})).saved,[])
console.log('PASS: separate customer order history and cart')
await assert.rejects(cj({op:'list'}),{code:'42501'})
const rates=async()=> (await db.query(`select public.shopmix_cj_rates('{"vid":"variant"}') data`)).rows[0].data
await assert.rejects(rates(),{code:'42501'})
await assert.rejects(db.query('select * from shopmix_private.cj_us_rates'),{code:'42501'})
await assert.rejects(db.query('select * from shopmix_private.cj_variants'),{code:'42501'})
await db.exec("set test.uid='"+admin+"'")
const variant={op:'save',pid:'product',vid:'variant',sku:'SKU',variant:'Blue',category:'Home',name:'Local test',
  stock:2,cost:1000,shipping:450,cents:2000,origin:'CN',zip:'10001',carrier:'Test',photo:'cj-image/test',published:true}
const imported=await cj(variant)
await db.exec(`reset role;
  insert into shopmix_private.cj_us_rates(vid,origin,zip,carrier,shipping)
  values ('variant','CN','90001','Demo',450),('variant','CN','99501','Demo',630),
         ('variant','US','90001','Other origin',900);
  set role authenticated`)
assert.deepEqual((await rates()).map(r=>r.shipping),[630,450])
const [saved]=await cj({op:'list'})
assert.equal(saved.profit,550)
assert.equal(saved.product_id,imported.id)
await assert.rejects(cj(variant),{code:'PT409'})
await assert.rejects(cart({op:'add',id:imported.id,qty:3}),/Insufficient inventory/)
const cjCart=await cart({op:'add',id:imported.id,qty:2})
assert.equal(cjCart.total,4000)
assert.equal(cjCart.delivery,0)
assert.equal(cjCart.items[0].cost,undefined)
await cj({...variant,version:saved.version,stock:1})
await assert.rejects(cart({...submit,code:'',quote:cjCart}),/Insufficient inventory/)
const [reviewed]=await cj({op:'list'})
await cj({op:'sync',origin:'CN',vid:'variant',version:reviewed.version,stock:0})
assert.equal((await cj({op:'list'}))[0].published,false)
console.log('PASS: CJ permissions, private cost, shipping, profit, stock limits and duplicate prevention')
await db.exec("set role authenticated; set test.uid='"+admin+"'")
await assert.rejects(db.query("select public.shopmix_cj_auto_sync('{\"op\":\"list\"}'::jsonb)"),{code:'42501'})
await db.exec("reset role; set role service_role; set request.jwt.claim.role='service_role'")
const autoRows=(await db.query("select public.shopmix_cj_auto_sync('{\"op\":\"list\"}'::jsonb) as data")).rows[0].data
assert.equal(autoRows.length,1)
assert.equal(autoRows[0].cents,2000)
const autoSync=(await db.query(`select public.shopmix_cj_auto_sync($1::jsonb) as data`,[
  JSON.stringify({op:'sync',vid:'variant',origin:'CN',version:autoRows[0].version,stock:7,cost:1100,shipping:575,carrier:'Current route'})
])).rows[0].data
assert.equal(autoSync.stock,7)
await db.exec('reset role')
assert.deepEqual((await db.query('select cents,published from public.products where id=$1',[imported.id])).rows[0],
  {cents:2000,published:false})
console.log('PASS: scheduled CJ service-role sync updates sourcing fields only')
const discount = async payload => (await db.query('select public.shopmix_discounts($1::jsonb) as data',[JSON.stringify(payload)])).rows[0].data
const listDiscounts=()=>discount({op:'discounts'})
const catalogPrice=async()=> (await db.query('select * from public.shopmix_catalog() where id=1')).rows[0]
const rule={op:'saveDiscount',starts_at:'2020-01-01T00:00:00Z',expires_at:'2100-01-01T00:00:00Z',minimum_cents:0,enabled:true,use_limit:1}
await db.exec("set test.uid='"+member+"'")
await assert.rejects(listDiscounts(),{code:'42501'})
await assert.rejects(discount({...rule,code:'TEST',percent_off:90}),{code:'42501'})
await db.exec("set test.uid='"+admin+"'")
await assert.rejects(discount({...rule,product_id:2,percent_off:20}),{code:'22023'})
for (const bad of [{percent_off:101},{fixed_cents:0},{fixed_cents:5,percent_off:5},{percent_off:5,use_limit:0},{percent_off:5,minimum_cents:-1},{percent_off:5,expires_at:rule.starts_at}]) {
  await assert.rejects(discount({...rule,code:'INVALID',...bad}),{code:'23514'})
}
await discount({...rule,product_id:1,percent_off:25,minimum_cents:3000})
assert.equal((await catalogPrice()).original_cents,1600)
assert.equal((await catalogPrice()).cents,1200)
const single=await cart({op:'set',id:1,qty:1})
assert.equal(single.subtotal,1600)
const double=await cart({op:'set',id:1,qty:2})
assert.equal(double.subtotal,2400)
assert.equal(double.items[0].original_cents,1600)
assert.equal(double.items[0].cents,1200)
for(const extra of [{code:'LATER',starts_at:'2090-01-01'},{code:'OLD',expires_at:'2021-01-01'},{code:'MIN',minimum_cents:2401},{code:'PAUSE',enabled:false}]) {
  await discount({...rule,percent_off:25,...extra})
  await assert.rejects(cart({op:'quote',code:extra.code}),/Invalid promotion/)
}
await discount({...rule,code:' free ',fixed_cents:5000,minimum_cents:2400})
const free=await cart({op:'quote',code:'free'})
assert.equal(free.total,0)
assert.equal(free.discount,2400)
assert.equal(free.code,'FREE')
await assert.rejects(cart({...submit,code:'FREE',quote:{...free,total:-500}}),/Cart changed/)
assert.ok((await listDiscounts()).filter(d=>d.code==='FREE'||d.product_id===1).every(d=>d.used===0))
await cart({...submit,code:'FREE',quote:free})
assert.equal((await catalogPrice()).cents,1600)
assert.ok((await listDiscounts()).filter(d=>d.code==='FREE'||d.product_id===1).every(d=>d.used===1))
await db.exec("set test.uid='"+member+"'")
await cart({op:'add',id:1,qty:2})
await assert.rejects(cart({op:'quote',code:'FREE'}),/Invalid promotion/)
await db.exec("set test.uid='"+admin+"'")
const sale=(await listDiscounts()).find(d=>d.product_id===1)
await discount({...rule,id:sale.id,version:sale.version,product_id:1,fixed_cents:250,use_limit:2})
assert.equal((await catalogPrice()).cents,1350)
await assert.rejects(discount({op:'deleteDiscount',id:sale.id,version:sale.version}),{code:'PT409'})
const edited=(await listDiscounts()).find(d=>d.product_id===1)
await discount({op:'deleteDiscount',id:edited.id,version:edited.version})
assert.equal((await catalogPrice()).cents,1600)
assert.equal((await cart({op:'history'})).find(o=>o.details.code==='FREE').details.total,0)
console.log('PASS: sales and codes, schedule, minimum, global usage, stale edits, free orders, snapshots')
// All queue checks use this in-memory database; no message transport is started.
const claim=async()=> (await db.query('select public.shopmix_claim_email() as job')).rows[0].job
const acknowledge=async ticket=>(await db.query("select public.shopmix_finish_email($1,'local-id',null,false) as ok",[ticket])).rows[0].ok
await db.exec('set role authenticated')
await assert.rejects(claim(),{code:'42501'})
await assert.rejects(db.query('select * from shopmix_private.order_emails'),{code:'42501'})
await db.exec('reset role')
await db.exec('set role anon')
await assert.rejects(claim(),{code:'42501'})
await db.exec('reset role')
const emailOrder=async()=> (await db.query(
  "insert into public.shopmix_orders(user_id,details,recipient,phone,address) values($1,$2,'Local','12345678','Test') returning id",
  [member,JSON.stringify(placed.details)])).rows[0].id
const countMail=async()=> (await db.query('select count(*)::int as total from shopmix_private.order_emails')).rows[0].total
const previous=await countMail()
assert.ok(previous>=2)
await db.exec('begin')
await emailOrder()
await db.exec('rollback')
assert.equal(await countMail(),previous)
await db.exec("update shopmix_private.order_emails set sent_at=now(),snapshot=null")
const oid=await emailOrder()
for (const status of ['Confirmed','Confirmed','Processing','Confirmed','Shipped','Out for delivery','Delivered','Cancelled','Cancelled']) {
  await db.query('update public.shopmix_orders set status=$1 where id=$2',[status,oid])
}
assert.equal(await countMail(),previous+5)
await db.exec('set role service_role')
let job=await claim()
assert.equal(job.event,'received')
assert.equal(job.snapshot.email,'member@example.test')
assert.equal(await claim(),null)
await db.exec("reset role; update shopmix_private.order_emails set available_at=now() where lease is not null; set role service_role")
const reclaimed=await claim()
assert.equal(reclaimed.event,'received')
assert.notEqual(reclaimed.lease,job.lease)
assert.equal(await acknowledge(job.lease),false)
assert.equal(await acknowledge(reclaimed.lease),true)
assert.equal(await acknowledge(reclaimed.lease),false)
for(const event of ['confirmed','shipped','delivered','cancelled']){
  job=await claim()
  assert.equal(job.event,event)
  assert.equal(job.order_id,oid)
  assert.equal(await acknowledge(job.lease),true)
}
assert.equal(await claim(),null)
await db.exec('reset role')
await emailOrder()
const uncertain=await claim()
await db.query("update shopmix_private.order_emails set first_attempt=now()-interval '24 hours',available_at=now() where lease=$1",[uncertain.lease])
assert.equal(await claim(),null)
await emailOrder()
await db.query("update auth.users set email='changed@example.test' where id=$1",[member])
assert.equal(await claim(),null)
assert.equal((await db.query('select count(*)::int n from shopmix_private.order_emails where snapshot is not null')).rows[0].n,0)
console.log('PASS: transactional email events, ordering, permissions, duplicate claims and retry expiry')
await db.exec(readFileSync(new URL(hold,migrations),'utf8'))
const beforeHold=await countMail()
await assert.rejects(emailOrder(),{code:'PT403'})
assert.equal(await countMail(),beforeHold)
console.log('PASS: checkout hold rejects new orders before queueing mail')
await db.close()
console.log('PASS: migrations, access control, dashboard, customers, product CRUD, stale writes and order status')
