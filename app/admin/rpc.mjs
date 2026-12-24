import {cjRequest} from './cj.mjs'

export async function adminRPC(access,payload) {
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
