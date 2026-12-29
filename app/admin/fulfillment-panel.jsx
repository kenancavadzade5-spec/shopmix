'use client'
import {useEffect,useState,useRef} from 'react'
import {Tracking} from '../profile/orders'
import {fixture,scenarios} from './fulfillment.mjs'
import s from './panel.module.css'

const labels={success:'Normal delivery',stock:'Unavailable stock',freight:'Freight changed',sku:'Supplier SKU mismatch',
 payment:'Unverified payment',timeout:'Lost response after creation'}
const actions={ready:'Submit simulation',created:'Simulate tracking',shipped:'Simulate delivery',failed:'Retry with form values',uncertain:'Reconcile test order'}
const post=(api,payload)=>api('',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})

function Wallet({api}){
 const [active,start]=useState(false),[balance,show]=useState(null),[error,fail]=useState(false)
 const pending=useRef(false)
 async function read(){
   if(pending.current)return
   pending.current=true
   try{show(await post(api,{op:'cjWallet'}));fail(false)}
   catch{fail(true);show(null)}
   finally{pending.current=false}
 }
 useEffect(()=>{
   if(!active)return
   const timer=setInterval(()=>{if(!document.hidden)read()},60000)
   return ()=>clearInterval(timer)
 },[active])
 return <section className={s.cj}>
   <div className={s.bar}><h2>CJ Wallet</h2>
     <button className={s.light} onClick={()=>{start(true);read()}}>{active?'Refresh balance':'Show live balance'}</button>
   </div>
   <p role="status">{error?'Balance unavailable. Check CJ API access.':balance?
     balance.amount+' USD available · '+new Date(balance.checkedAt).toLocaleTimeString()+' · Refreshes every minute':
     active?'Reading balance…':'Read-only. Test orders never use your wallet.'}</p>
 </section>
}
export default function Fulfillment({initial,api}){
 const [data,set]=useState(initial),[live,mode]=useState(false),[busy,wait]=useState(false),[error,fail]=useState('')
 const [page,go]=useState(0)
 const form=useRef(null),lock=useRef(false),key=useRef(null)
 function test(row){
   const input=Object.fromEntries(new FormData(form.current))
   key.current??=crypto.randomUUID()
   const {scenario,sku,qty,strategy,...address}=input
   return run({op:'cjTest',id:row?.id||key.current,revision:row?.revision||0,
     scenario,sku,qty:Number(qty),automatic:strategy==='auto',address})
 }
 async function run(payload,next=page){
   if(lock.current)return
   lock.current=true;wait(true);fail('')
   try{
     if(payload)await post(api,payload)
     const fresh=await api('?section=fulfillment&page='+next)
     set(fresh);go(next);key.current=null
   }catch(e){fail(e.message)}
   finally{lock.current=false;wait(false)}
 }
 return <>
   <section className={s.cj}>
     <div className={s.actions}>
       <button className={live?s.light:''} aria-pressed={!live} onClick={()=>mode(false)}>Test Mode</button>
       <button className={!live?s.light:''} aria-pressed={live} onClick={()=>mode(true)}>Live Mode · {data.enabled?'Enabled':'Locked'}</button>
     </div>
     <p>{live?(data.held?'Checkout is locked. Live submission is blocked.':data.enabled?'Only verified paid orders are eligible.':'Live dispatch is disabled on the server.'):
       'Simulation only. Use fictional details. No CJ order, payment or customer notification.'}</p>
     {error&&<p role="alert">{error}</p>}
   </section>
   <Wallet api={api}/>
   <div hidden={live}>
   <section className={s.cj}>
     <h2>Test order</h2>
     <form ref={form} onSubmit={e=>{e.preventDefault();test()}}>
       <fieldset disabled={busy}>
         <div className={s.dispatchGrid}>
           <label>Fulfillment<select name="strategy"><option value="manual">Manual · step by step</option><option value="auto">Automatic · full simulation</option></select></label>
           <label>Scenario<select name="scenario">{scenarios.map(v=><option key={v} value={v}>{labels[v]}</option>)}</select></label>
           <label>Product SKU<input name="sku" defaultValue="TEST-SKU-01" maxLength={60}/></label>
           <label>Quantity<input name="qty" type="number" defaultValue="1"/></label>
           {Object.entries(fixture).map(([k,v])=><label key={k}>{k==='zip'?'ZIP code':k[0].toUpperCase()+k.slice(1)}
             <input name={k} defaultValue={v} maxLength={k==='street'?150:50}/></label>)}
         </div>
         <small>Test Ground · 12 units in stock · $8.00 each · $4.25 shipping</small>
         <button>Create test order</button>
       </fieldset>
     </form>
   </section>
   <h2>Recent test orders</h2>
   {!data.tests.length&&<p>No simulations yet.</p>}
   {data.tests.map(row=>{
     const r=row.result
     return <section key={row.id} className={s.cj}>
       <div className={s.bar}><b>TEST · {row.id.slice(0,8)} · {r.state}</b><small>{r.automatic?'Automatic':'Manual'} · {new Date(row.updated).toLocaleString()}</small></div>
       <p>{r.sku} × {r.qty} · {labels[r.scenario]} · {r.events.map(x=>x.code.replaceAll('_',' ')).join(' → ')}</p>
       {r.cj&&<p>CJ reference · {r.cj}</p>}
       {actions[r.state]&&<button disabled={busy} onClick={()=>test(row)}>{actions[r.state]}</button>}
       <details><summary>My Orders preview · test only</summary>
         <Tracking order={{status:r.state,details:{tracking:{carrier:'Test Ground',number:r.tracking,status:r.state}}}}/>
       </details>
     </section>
   })}
   </div>
   {live&&<section className={s.cj}>
     <h2>Live dispatch queue</h2>
     <div className={s.actions}>
       <button disabled={busy||!data.enabled||!data.automatic} onClick={()=>run({op:'cjStrategy',automatic:false})}>Manual{!data.automatic?' ✓':''}</button>
       <button disabled={busy||!data.enabled||data.automatic} onClick={()=>{if(confirm('Allow the worker to submit all eligible paid orders to CJ?'))run({op:'cjStrategy',automatic:true})}}>Automatic{data.automatic?' ✓':''}</button>
     </div>
     <p>Manual approval by default. Automatic dispatch requires the worker setting. CJ balance payments are disabled.</p>
     {!data.live.length&&<p>No verified orders waiting.</p>}
     {data.live.slice(0,20).map(row=><div key={row.id} className={s.cj}>
       <strong>{row.id} · {row.state}</strong>
       <p>{row.cj||'No CJ reference'} · {row.tracking||'No tracking'} · {row.provider_status} {row.error_code}</p>
       {['waiting','failed'].includes(row.state)&&<button disabled={busy||!data.enabled} onClick={()=>run({op:'cjApprove',id:row.id})}>Approve dispatch</button>}
       {row.state==='uncertain'&&<form onSubmit={e=>{e.preventDefault();run({op:'cjReconcile',id:row.id,candidate:new FormData(e.currentTarget).get('cj')})}}>
         <label>Existing CJ order ID<input name="cj" required maxLength={100}/></label>
         <button disabled={busy||!data.enabled}>Verify existing order</button>
       </form>}
     </div>)}
     <div className={s.actions}><button disabled={busy||!page} onClick={()=>run(null,page-1)}>Previous</button>
       <button disabled={busy||data.live.length<=20} onClick={()=>run(null,page+1)}>Next</button></div>
   </section>}
   <section className={s.cj}><h2>Activity &amp; errors</h2>
     {!data.events.length&&<p>No activity yet.</p>}
     {data.events.map((e,i)=><p key={i}>{new Date(e.happened).toLocaleString()} · {e.mode} · {e.id.slice(0,8)} · {e.code.replaceAll('_',' ')}</p>)}
   </section>
 </>
}
