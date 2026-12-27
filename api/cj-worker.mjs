import {lookup,quote} from '../app/admin/cj.mjs'
import {syncCJSnapshot} from './cj-sync.mjs'

const interval=6*60*60*1000

export function scheduleCJ(run) {
  let timer, stopped=false
  function schedule() {
    // Keep the original UTC slots even across restarts and slow batches.
    timer=setTimeout(async()=>{
      try {
        console.log('[CJ sync]',await run())
      } catch {
        console.error('[CJ sync] batch failed')
      } finally {
        if (!stopped) schedule()
      }
    },interval-Date.now()%interval)
  }
  schedule()
  return ()=>{stopped=true; clearTimeout(timer)}
}

export async function runCJ({db,secret}) {
  if (!process.env.CJ_API_KEY) throw Error('Missing CJ configuration')
  async function rpc(payload) {
    const response=await fetch(db+'/rest/v1/rpc/shopmix_cj_auto_sync',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{apikey:secret,'Content-Type':'application/json'},
      body:JSON.stringify({payload})
    })
    if (!response.ok) throw Error('CJ database request failed')
    return response.json()
  }
  const rows=await rpc({op:'list'})
  if (!Array.isArray(rows)) throw Error('Invalid CJ list')
  return syncCJSnapshot(rows,{lookup,quote,update:rpc})
}
