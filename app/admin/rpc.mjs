import {cjRequest} from './cj.mjs'

export async function adminRPC(access,payload) {
  if (['discounts','saveDiscount','deleteDiscount'].includes(payload.op)) return rpc(access,'shopmix_discounts',payload)
  if (payload.op==='cj') return rpc(access,'shopmix_cj',{op:'list',page:payload.page})
  if (!['cjLookup','cjQuote','cjImport','cjSync','cjUnpublish'].includes(payload.op)) return rpc(access,'shopmix_admin',payload)
  const check=await rpc(access,'shopmix_admin',{op:'check'})
  if (!check.ok) return check
  if ((await check.json())?.allowed !== true) return Response.json({},{status:403})
  return cjRequest(payload,data=>rpc(access,'shopmix_cj',data))
}

async function rpc(access,name,payload) {
  return fetch('https://vcgtmonpbeleckvpszjd.supabase.co/rest/v1/rpc/'+name, {
    method: 'POST', cache: 'no-store', redirect: 'error',
    headers: {
      apikey: 'sb_publishable_nzqvQAv8PkV-Risk834AKA_jrzgylAC',
      Authorization: 'Bearer ' + access,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({payload}),
    signal: AbortSignal.timeout(12000)
  })
}
