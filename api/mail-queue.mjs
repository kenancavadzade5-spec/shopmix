import {orderEmail} from './order-email.mjs'

export function mailConfig(env) {
  const {SUPABASE_URL:db,SUPABASE_SECRET_KEY:secret,RESEND_API_KEY:key,
    RESEND_FROM:from,SITE_URL:site}=env
  if (!db || !secret || !key || !from || !site) throw Error('Missing mail worker configuration')
  const base=new URL(db)
  const store=new URL(site)
  if (base.protocol!=='https:' || !base.hostname.endsWith('.supabase.co') || base.port ||
      base.username || base.password || store.protocol!=='https:' || store.username || store.password ||
      !secret.startsWith('sb_secret_') || /[\r\n]/.test(from)) throw Error('Invalid mail worker configuration')
  return {db:base.origin,secret,key,from,site:store.origin}
}

// The caller supplies transport explicitly. Rendering, importing and testing never initiate delivery.
export async function processOne(config,transport) {
  async function rpc(action,body) {
    const res=await transport(config.db+'/rest/v1/rpc/shopmix_'+action+'_email',{
      method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000),
      headers:{apikey:config.secret,'Content-Type':'application/json'},
      body:JSON.stringify(body)
    })
    if (!res.ok) throw Error('Mail queue unavailable')
    return res.json()
  }
  const job=await rpc('claim',{})
  if (!job) return 'idle'
  async function finish(provider,failure,retry=false) {
    const updated=await rpc('finish',{ticket:job.lease,provider,failure,retry})
    if (updated!==true) throw Error('Stale mail lease')
    return provider ? 'accepted' : retry ? 'retry' : 'failed'
  }
  let message
  try {
    message=orderEmail(job,config)
  } catch {
    return finish(null,'invalid_snapshot')
  }
  if (!(Date.parse(job.expires_at)>Date.now()+20000)) throw Error('Expired mail lease')
  let response
  try {
    response=await transport('https://api.resend.com/emails',{
      method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),
      headers:{Authorization:'Bearer '+config.key,'Content-Type':'application/json',
        'Idempotency-Key':'shopmix/order/'+job.order_id+'/'+job.event},
      body:JSON.stringify(message)
    })
  } catch {
    return finish(null,'transport',true)
  }
  const data=await response.json().catch(()=>null)
  if (response.ok && typeof data?.id==='string' && data.id)
    return finish(data.id,null)
  const retry=response.ok || [408,429].includes(response.status) || response.status>=500 ||
    (response.status===409 && data?.name==='concurrent_idempotent_requests')
  return finish(null,'resend_'+response.status,retry)
}
