import {useState} from 'react'
import s from './panel.module.css'

export async function aiAdmin(values={},signal){
  const res=await fetch('/api/shopmix-ai',{method:'POST',signal,
    headers:{'Content-Type':'application/json'},body:JSON.stringify({...values,admin:true})})
  if(!res.ok)throw Error(res.status===401?'Sign in again to manage ShopMix AI.':'AI settings unavailable. Check the server configuration.')
  return res.json()
}
export default function AISettings({initial}){
  const [stats,setStats]=useState(initial)
  const [enabled,toggle]=useState(initial.enabled)
  const [limit,setLimit]=useState(initial.limit)
  const [busy,wait]=useState(false)
  const [notice,say]=useState('')
  async function save(e){
    e.preventDefault()
    wait(true)
    try{
      setStats(await aiAdmin({save:true,enabled,limit:Number(limit)}))
      say('Settings saved.')
    }catch(e){say(e.message)}finally{wait(false)}
  }
  return <form className={s.feedback} onSubmit={save}>
    <h2>{stats.demo?'Demo Mode':'OpenAI'} · {stats.enabled?'Enabled':'Disabled'}</h2>
    {stats.temporary&&<p>Temporary demo settings and counters apply to this server instance only. They reset on restart.</p>}
    <p>Accepted messages today (UTC) <b>{stats.used} / {stats.limit}</b></p>
    <progress value={stats.used} max={stats.limit}/>
    <p>Total messages <b>{stats.total}</b> · 8 per visitor per minute</p>
    <label><input type="checkbox" checked={enabled} onChange={e=>toggle(e.target.checked)}/> Enable ShopMix AI</label>
    <label>Daily message limit <input required type="number" min="1" max="10000" value={limit} onChange={e=>setLimit(e.target.value)}/></label>
    <button disabled={busy}>Save settings</button>
    <span role="status">{notice}</span>
  </form>
}
