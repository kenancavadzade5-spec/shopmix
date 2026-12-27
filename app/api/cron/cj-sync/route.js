import {timingSafeEqual} from 'node:crypto'
import {lookup,quote} from '../../../../app/admin/cj.mjs'
import {syncCJSnapshot} from '../../../../api/cj-sync.mjs'

export const runtime='nodejs'
export const dynamic='force-dynamic'
export const maxDuration=300

const supabase='https://vcgtmonpbeleckvpszjd.supabase.co'

function authorized(request,secret) {
  if (!secret) return false
  const provided=request.headers.get('authorization') || ''
  const expected=`Bearer ${secret}`
  const left=Buffer.from(provided)
  const right=Buffer.from(expected)
  return left.length===right.length && timingSafeEqual(left,right)
}

async function rpc(key,payload) {
  const response=await fetch(`${supabase}/rest/v1/rpc/shopmix_cj_auto_sync`,{
    method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json'},
    body:JSON.stringify({payload})
  })
  if (!response.ok) throw Error('CJ sync database request failed')
  return response.json()
}

export async function GET(request) {
  if (!authorized(request,process.env.CRON_SECRET)) return Response.json({error:'Unauthorized'}, {status:401})
  if (!process.env.CJ_API_KEY || !process.env.SUPABASE_SECRET_KEY)
    return Response.json({error:'CJ sync is not configured'}, {status:503})
  try {
    const rows=await rpc(process.env.SUPABASE_SECRET_KEY,{op:'list'})
    const summary=await syncCJSnapshot(Array.isArray(rows)?rows:[],{
      lookup,quote,update:payload=>rpc(process.env.SUPABASE_SECRET_KEY,payload)
    })
    if (summary.failed===summary.total && summary.total>0)
      return Response.json({error:'CJ sync failed',summary},{status:502})
    console.log('[CJ sync]',JSON.stringify(summary))
    return Response.json({ok:true,...summary})
  } catch {
    console.error('[CJ sync] batch failed')
    return Response.json({error:'CJ sync failed'},{status:502})
  }
}
