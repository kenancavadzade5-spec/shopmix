import test from 'node:test'
import assert from 'node:assert/strict'
import {simulate,fixture,prepare} from '../app/admin/fulfillment.mjs'
import {adminRPC} from '../app/admin/rpc.mjs'
import {wallet,createUnpaidOrder,cjDetail} from '../app/admin/cj.mjs'
import {tracking,runDispatch,workerTick} from '../api/dispatch-worker.mjs'
const input={id:crypto.randomUUID(),automatic:true,scenario:'success',sku:'TEST-SKU-01',qty:1}
test('manual and automatic simulations never contact CJ, including lost responses',async t=>{
 const network=t.mock.method(global,'fetch',()=>{throw Error('network')})
 const auto=await simulate(input)
 assert.equal(auto.state,'delivered')
 assert.ok(auto.cj.startsWith('TEST-CJ-')&&auto.tracking.startsWith('TEST-'))
 let prior
 for(const state of ['ready','created','shipped','delivered']){
   prior=await simulate({...input,automatic:false},prior)
   assert.equal(prior.state,state)
 }
 await assert.rejects(simulate(input,prior))
 const lost=await simulate({...input,scenario:'timeout'})
 assert.equal(lost.state,'uncertain')
 await assert.rejects(simulate(input,lost))
 assert.equal(network.mock.callCount(),0)
})
for(const [field,value,error] of [
 ['address',{zip:'00000'},'invalid_address'],['address',{country:'CA'},'invalid_address'],
 ['address',{street:''},'invalid_address'],['address',{phone:'abc'},'invalid_address'],
 ['address',{state:'ZZ'},'invalid_address'],['sku','wrong','sku_mismatch'],['qty',0,'invalid_quantity'],
 ['scenario','payment','payment_unverified'],['scenario','freight','freight_changed'],
 ['scenario','stock','insufficient_stock'],['scenario','sku','sku_mismatch']
]){
 test('simulation rejects '+JSON.stringify(value)+' before submission',async()=>{
   const result=await simulate({...input,[field]:value})
   assert.equal(result.events[0].code,error)
   assert.equal(result.cj,undefined)
   assert.equal((await simulate(input,result)).state,'delivered')
 })
}
test('price changes, duplicate lines and changed shipping routes fail closed',async()=>{
 const line={sku:'s',pid:'p',vid:'v',cost:42,qty:1,carrier:'test',origin:'US'}
 const job={lines:[line],address:fixture,shipping:150}
 await assert.rejects(prepare(job,{lookup:async()=>({pid:'p',variants:[{vid:'v',sku:'s',cost:43}]})}),/cost_changed/)
 await assert.rejects(prepare({...job,lines:[line,line]},{}),/invalid_sku/)
 await assert.rejects(prepare({...job,lines:[line,{...line,vid:'v2',carrier:'z'}]},{}),/incompatible_route/)
})
test('worker and live requests default off, wallet requires admin and submissions require verified payment',async t=>{
 const mock=t.mock.method(global,'fetch',async()=>Response.json({allowed:false}))
 assert.equal(await workerTick({}),'disabled')
 assert.equal(await runDispatch({}),'disabled')
 for(const op of ['cjWallet','cjTest','cjApprove','cjStrategy','cjReconcile']){
   assert.equal((await adminRPC('user',{op})).status,403)
 }
 assert.ok(mock.mock.calls.every(c=>c.arguments[0].endsWith('/rpc/shopmix_admin')))
 for(const [changes,reason] of [[{checkoutOpen:false},'checkout_or_fulfillment_disabled'],[{paymentVerified:false},'payment_not_verified'],[{paymentCurrency:'AZN'},'payment_snapshot_mismatch']]){
   const calls=[]
   const result=await runDispatch({enabled:true,rpc:async payload=>{
     calls.push(payload.op)
     return {id:input.id,orderId:input.id,action:'create',checkoutOpen:true,paymentVerified:true,paymentStatus:'success',
       paymentAmountCents:200,orderAmountCents:200,paymentCurrency:'USD',orderCurrency:'USD',...changes}
   }})
   assert.equal(result,reason)
   assert.deepEqual(calls,['take','error'])
 }
})
test('admin simulator saves a revision without triggering live mode or supplier calls',async t=>{
 const calls=[]
 t.mock.method(global,'fetch',async(url,opts)=>{
   calls.push(url)
   const {payload}=JSON.parse(opts.body)
   if(payload.op==='check')return Response.json({allowed:true})
   assert.equal(payload.op,'saveTest')
   assert.equal(payload.result.state,'delivered')
   assert.equal(payload.result.enabled,undefined)
   return Response.json({ok:true})
 })
 assert.equal((await adminRPC('admin',{...input,op:'cjTest',revision:0,enabled:true,payType:2})).status,200)
 assert.equal(calls.length,2)
 assert.ok(calls.every(url=>url.includes('.supabase.co/')))
})
test('CJ wire contract uses read-only balance, create only and detail; never retries an ambiguous create',async t=>{
 const before={...process.env}
 t.after(()=>{for(const k of ['CJ_ACCESS_TOKEN','CJ_FULFILLMENT_LIVE'])if(k in before)process.env[k]=before[k];else delete process.env[k]})
 process.env.CJ_ACCESS_TOKEN='fake'
 delete process.env.CJ_FULFILLMENT_LIVE
 const calls=[]
 t.mock.method(global,'fetch',async(url,opts)=>{
   calls.push([url,opts.method])
   if(url.endsWith('createOrderV2')){
     assert.equal(JSON.parse(opts.body).payType,3)
     throw Error('offline')
   }
   return Response.json({result:true,code:200,data:{amount:'0.00',orderId:'cj1',orderStatus:'SHIPPED',trackNumber:'A1'}})
 })
 await assert.rejects(createUnpaidOrder({payType:3}))
 process.env.CJ_FULFILLMENT_LIVE='true'
 await assert.rejects(createUnpaidOrder({payType:2}))
 assert.equal((await wallet()).amount,'0.00')
 await assert.rejects(createUnpaidOrder({payType:3}))
 assert.deepEqual(tracking(await cjDetail('cj1')),{tracking:'A1',state:'shipped',status:'SHIPPED'})
 assert.equal(calls.length,3)
 assert.deepEqual(calls.map(([url,m])=>[url.split('/').pop(),m]),[['getBalance','GET'],['createOrderV2','POST'],['getOrderDetail?orderId=cj1','GET']])
})