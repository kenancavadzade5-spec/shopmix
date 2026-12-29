import {canSubmitCJOrder} from './cj-fulfillment.mjs'
import {prepare} from '../app/admin/fulfillment.mjs'
import * as cj from '../app/admin/cj.mjs'
import {setTimeout as delay} from 'node:timers/promises'
import {pathToFileURL} from 'node:url'

const safeErrors=new Set(['invalid_address','invalid_items','invalid_sku','invalid_quantity','incompatible_route',
 'invalid_freight','sku_mismatch','cost_changed','insufficient_stock','freight_changed','identity_mismatch',
 'payment_not_verified','payment_snapshot_mismatch','checkout_or_fulfillment_disabled','invalid_order_id'])
export function tracking(row){
 const status=row.orderStatus
 if(typeof status!=='string'||!status.match(/^[A-Z_ ]{2,45}$/))throw Error('unknown_status')
 const number=typeof row.trackNumber==='string'?row.trackNumber.trim():''
 if(number.length>150||/[\x00-\x1f]/.test(number))throw Error('invalid_tracking')
 const state=['DELIVERED','COMPLETED'].includes(status)?'delivered':
   ['CANCELLED','CANCELED','CLOSED'].includes(status)?'cancelled':
   ['SHIPPED','DISPATCHED','IN_TRANSIT'].includes(status)?'shipped':'created'
 return {status,state,tracking:number}
}
export async function runDispatch({enabled=false,automatic=false,rpc,provider=cj}){
 if(enabled!==true)return 'disabled'
 const job=await rpc({op:'take',automatic:automatic===true})
 if(job.action==='idle')return 'idle'
 const update=(op,fields={})=>rpc({op,id:job.id,lease:job.lease,...fields})
 let fallback='preflight_failed'
 try{
   if(['track','reconcile'].includes(job.action)){
     fallback='tracking_failed'
     const row=await provider.cjDetail(job.cj)
     if(row.orderId!==job.cj)throw Error('identity_mismatch')
     if(job.action==='reconcile'){
       if((row.orderNumber||row.orderNum)!=='SM-'+job.id)throw Error('identity_mismatch')
       await update('created',{cj:job.cj})
     }else await update('track',tracking(row))
     return job.action
   }
   if(job.action!=='create'||job.id!==job.orderId)throw Error('invalid_order_id')
   const gate=canSubmitCJOrder({...job,enabled})
   if(!gate.ok)throw Error(gate.reason)
   if(job.orderCurrency!=='USD')throw Error('payment_snapshot_mismatch')
   const body=await prepare(job,provider)
   fallback='claim_failed'
   if((await update('claim'))?.ok!==true)throw Error('claim_failed')
   fallback='submission_uncertain'
   const result=await provider.createUnpaidOrder(body)
   if(!result?.orderId||typeof result.orderId!=='string'||(result.orderNumber&&result.orderNumber!==body.orderNumber))throw Error('identity_mismatch')
   await update('created',{cj:result.orderId})
   return 'created'
 }catch(e){
   const code=safeErrors.has(e.message)?e.message:fallback
   await update('error',{code})
   return code
 }
}

export async function workerTick(env){
 if(env.CJ_FULFILLMENT_LIVE!=='true')return 'disabled'
 const base=new URL(env.SUPABASE_URL)
 if(base.hostname!=='vcgtmonpbeleckvpszjd.supabase.co'||base.protocol!=='https:'||base.port||!env.SUPABASE_SECRET_KEY)
   throw Error('Invalid database configuration')
 async function rpc(payload){
   const response=await fetch(base.origin+'/rest/v1/rpc/shopmix_dispatch_worker',{
     method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
     headers:{apikey:env.SUPABASE_SECRET_KEY,'Content-Type':'application/json'},body:JSON.stringify({payload})
   })
   if(!response.ok)throw Error('queue_unavailable')
   return response.json()
 }
 return runDispatch({enabled:true,automatic:env.CJ_FULFILLMENT_AUTO==='true',rpc})
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.env.CJ_FULFILLMENT_LIVE!=='true')console.log('CJ live fulfillment disabled.')
 else {
   let running=true
   for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{running=false})
   while(running){
     try{await workerTick(process.env)}catch{console.error('CJ dispatch queue unavailable.')}
     if(running)await delay(15000)
   }
 }
}