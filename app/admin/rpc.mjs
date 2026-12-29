import {cjRequest,wallet} from './cj.mjs'
import {simulate} from './fulfillment.mjs'

async function fulfillment(access,payload){
  const db=data=>rpc(access,'shopmix_fulfillment',data)
  if(payload.op==='fulfillment'){
    const response=await db(payload)
    if(!response.ok)return response
    const data=await response.json()
    return Response.json({...data,enabled:data.held===false&&process.env.CJ_FULFILLMENT_LIVE==='true'})
  }
  const check=await rpc(access,'shopmix_admin',{op:'check'})
  if(!check.ok)return check
  if((await check.json())?.allowed!==true)return Response.json({},{status:403})
  if(payload.op==='cjWallet'){
    try{return Response.json(await wallet())}
    catch{return Response.json({error:'Wallet unavailable. Check CJ credentials or retry later.'},{status:422})}
  }
  if(['cjApprove','cjReconcile','cjStrategy'].includes(payload.op)){
    if(process.env.CJ_FULFILLMENT_LIVE!=='true')return Response.json({error:'Live mode is disabled.'},{status:422})
    return db(payload)
  }
  const {id,revision}=payload
  if(!Number.isSafeInteger(revision)||revision<0||typeof id!=='string')return Response.json({},{status:400})
  let prior
  if(revision){
    const response=await db({op:'readTest',id})
    if(!response.ok)return response
    const record=await response.json()
    if(record.revision!==revision)return Response.json({code:'PT409'},{status:409})
    prior=record.result
  }
  let result
  try{
    if(prior?.state==='uncertain'){
      result={...prior,state:'created',events:[{code:'reconciled_existing_order'}]}
    }else{
      const input=prior&&prior.state!=='failed'?prior:payload
      result=await simulate(input,prior)
    }
  }catch{return Response.json({error:'Invalid or completed test.'},{status:422})}
  return db({op:'saveTest',id,revision,result})
}

export async function adminRPC(access,payload) {
  if(['fulfillment','cjTest','cjWallet','cjApprove','cjReconcile','cjStrategy'].includes(payload.op))return fulfillment(access,payload)
  if (['feedback','moderate','specs','saveSpecs'].includes(payload.op)) return rpc(access,'shopmix_community',payload)
  if (payload.op==='cjRates') return rpc(access,'shopmix_cj_rates',{vid:payload.vid})
  if (['discounts','saveDiscount','deleteDiscount'].includes(payload.op)) return rpc(access,'shopmix_discounts',payload)
  if (payload.op==='cj') return rpc(access,'shopmix_cj',{op:'list',page:payload.page})
  if (!['cjLookup','cjQuote','cjImport','cjSync','cjUnpublish'].includes(payload.op)) return rpc(access,'shopmix_admin',payload)
  const check=await rpc(access,'shopmix_admin',{op:'check'})
  if (!check.ok) return check
  if ((await check.json())?.allowed !== true) return Response.json({},{status:403})
  return cjRequest(payload,data=>rpc(access,'shopmix_cj',data))
}

function rpc(access,name,payload) {
  return supabaseRequest(access,'rest/v1/rpc/'+name,{payload})
}

export function supabaseRequest(access,path,body,timeout=12000) {
  return fetch('https://vcgtmonpbeleckvpszjd.supabase.co/'+path, {
    method: body ? 'POST' : 'GET', cache: 'no-store', redirect: 'error',
    headers: {
      apikey: 'sb_publishable_nzqvQAv8PkV-Risk834AKA_jrzgylAC',
      Authorization: 'Bearer ' + access,
      'Content-Type': 'application/json',
      ...(path==='rest/v1/profiles' && body ? {Prefer:'return=representation'} : {})
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout)
  })
}
