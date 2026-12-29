// Isolated PostgreSQL only. No credentials, real payments, CJ requests or customers.
import {PGlite} from '@electric-sql/pglite'
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {runDispatch} from '../api/dispatch-worker.mjs'
import {fixture,simulate} from '../app/admin/fulfillment.mjs'
import {shipment} from '../app/profile/order-info.mjs'

const db=new PGlite()
const admin=crypto.randomUUID(),customer=crypto.randomUUID(),testId=crypto.randomUUID()
const migrationDir=new URL('../supabase/migrations/',import.meta.url)
await db.exec(`create role anon; create role authenticated; create role service_role;
 create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,last_sign_in_at timestamptz,raw_app_meta_data jsonb);
 create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
 insert into auth.users(id) values ('${admin}'),('${customer}');`)
let hold
for(const file of readdirSync(migrationDir).filter(f=>f.endsWith('.sql')).sort()){
 const sql=readFileSync(new URL(file,migrationDir),'utf8')
 if(file.endsWith('_checkout_hold.sql'))hold=sql
 else await db.exec(sql)
}
const query=async(sql,args=[])=>(await db.query(sql,args)).rows[0]
const rpc=async payload=>(await query('select public.shopmix_dispatch_worker($1) data',[JSON.stringify(payload)])).data
const panel=async payload=>(await query('select public.shopmix_fulfillment($1) data',[JSON.stringify(payload)])).data
const asAdmin=()=>db.exec(`reset role; set role authenticated; set test.uid='${admin}'`)
const asWorker=()=>db.exec('reset role; set role service_role')
await db.exec(`insert into shopmix_private.admins values('${admin}');
 insert into shopmix_private.cj_variants(product_id,pid,vid,sku,variant,origin,zip,carrier,stock,cost,shipping)
 values(1,'P','V','S','Variant','US','94105','Ground',10,300,150);
 set role authenticated; set test.uid='${customer}'`)
await assert.rejects(panel({op:'fulfillment'}),{code:'42501'})
await asAdmin()
await assert.rejects(rpc({op:'take'}),{code:'42501'})
await assert.rejects(query('select * from shopmix_private.cj_dispatch'),{code:'42501'})
const test=await simulate({id:testId,sku:'TEST-SKU-01',qty:1,automatic:true,scenario:'success'})
const save={op:'saveTest',id:testId,revision:0,result:test}
await panel(save)
await assert.rejects(panel(save),{code:'PT409'})
assert.equal((await panel({op:'fulfillment'})).tests[0].result.tracking,test.tracking)
await db.exec('reset role')
assert.equal((await query('select count(*)::int n from public.shopmix_orders')).n,0)
console.log('PASS admin permissions, isolated simulation, duplicate key and test history')
const lines=[{id:1,sku:'S',vid:'V',pid:'P',origin:'US',carrier:'Ground',cost:300,qty:2}]
async function enqueue(ref=crypto.randomUUID()){
 await db.exec('reset role')
 const {id}=await query(`insert into public.shopmix_orders(user_id,status,recipient,phone,address,details)
 values($1,'Confirmed',$2,$3,$4,'{"currency":"USD","total":2000,"items":[{"id":1,"qty":2}]}') returning id`,
 [customer,fixture.name,fixture.phone,fixture.street])
 await query(`insert into shopmix_private.cj_dispatch(id,payment_ref,verified_at,amount,currency,destination,lines,shipping)
 values($1,$2,now(),2000,'USD',$3,$4,150)`,[id,ref,JSON.stringify(fixture),JSON.stringify(lines)])
 return id
}
const id=await enqueue('only-once')
await assert.rejects(enqueue('only-once'),{code:'23505'})
await asWorker()
assert.equal((await rpc({op:'take',automatic:true})).action,'idle')
async function approve(id){
 await asAdmin()
 await panel({op:'cjApprove',id})
 await assert.rejects(panel({op:'cjApprove',id}),{code:'PT409'})
 await asWorker()
}
await approve(id)
let calls=0
const provider={
 lookup:async()=>({pid:'P',variants:[{sku:'S',vid:'V',cost:300}]}),
 inventory:async()=>10,
 freight:async(origin,zip,products)=>{assert.equal(products[0].quantity,2);return [{carrier:'Ground',shipping:150}]},
 createUnpaidOrder:async body=>{calls++;assert.equal(body.payType,3);return {orderId:'mock-'+body.orderNumber,orderNumber:body.orderNumber}},
 cjDetail:async cj=>({orderId:cj,orderStatus:'SHIPPED',trackNumber:'TEST-123'})
}
const dispatch=(extra={})=>runDispatch({enabled:true,automatic:true,rpc,provider,...extra})
assert.deepEqual((await Promise.all([dispatch(),dispatch()])).sort(),['created','idle'])
assert.equal(calls,1)
assert.equal(await dispatch(),'track')
await db.exec(`reset role; set role authenticated; set test.uid='${customer}'`)
const history=async()=>(await query(`select public.shopmix_cart('{"op":"history"}') h`)).h
let order=(await history()).find(x=>x.id===id)
assert.equal(order.status,'Shipped')
assert.equal(shipment(order.details).number,'TEST-123')
await asAdmin()
assert.equal((await history()).length,0)
assert.equal((await panel({op:'fulfillment'})).live[0].cj,'mock-SM-'+id)
console.log('PASS manual approval, unique payment, racing workers, CJ reference, My Orders tracking and ownership')
await panel({op:'cjStrategy',automatic:true})
const second=await enqueue()
await asWorker()
assert.equal(await dispatch({provider:{...provider,inventory:async()=>0}}),'insufficient_stock')
assert.equal(await dispatch(),'idle')
await approve(second)
assert.equal(await dispatch({provider:{...provider,createUnpaidOrder:async()=>{throw Error('secret payload')}}}),'submission_uncertain')
assert.equal(await dispatch(),'idle')
await asAdmin()
await assert.rejects(panel({op:'cjApprove',id:second}),{code:'PT409'})
await panel({op:'cjReconcile',id:second,candidate:'existing'})
await asWorker()
assert.equal(await dispatch(),'identity_mismatch')
await asAdmin()
await panel({op:'cjReconcile',id:second,candidate:'existing'})
await asWorker()
assert.equal(await dispatch({provider:{...provider,cjDetail:async()=>({orderId:'existing',orderNumber:'SM-'+second})}}),'reconcile')
assert.equal(await dispatch(),'track')
assert.equal(calls,1)
await asAdmin()
const log=await panel({op:'fulfillment'})
assert.ok(log.events.some(e=>e.code==='submission_uncertain'))
assert.ok(!JSON.stringify(log).includes('secret payload'))
console.log('PASS automatic, failed preflight, retry, uncertain response, reconciliation and redacted log')
const third=await enqueue()
await asWorker()
const lease=await rpc({op:'take',automatic:true})
assert.equal(lease.id,third)
await db.exec('reset role')
await db.exec(hold)
await asWorker()
await assert.rejects(rpc({op:'claim',id:third,lease:lease.lease}),{code:'PT409'})
assert.equal(await dispatch(),'idle')
await asAdmin()
assert.equal((await panel({op:'fulfillment'})).held,true)
await assert.rejects(panel({op:'cjStrategy',automatic:true}),{code:'42501'})
console.log('PASS checkout hold before submission and locked strategy')
await db.close()