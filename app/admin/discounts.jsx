'use client'

import {useEffect,useRef,useState} from 'react'
import {money,usdCents} from '../money.mjs'
import s from './panel.module.css'

const usd = cents => money(cents,'USD')
const localTime = value => {
  const time = new Date(value)
  return new Date(time.getTime()-time.getTimezoneOffset()*60000).toISOString().slice(0,16)
}
const date = new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeStyle:'short'})

function DiscountEditor({rule,remove,api,close,refresh}) {
  const modal=useRef(null)
  const [product,setProduct]=useState(!!rule.product_id)
  const [fixed,setFixed]=useState(!!rule.fixed_cents)
  const [products,setProducts]=useState(null)
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  useEffect(()=>{
    const dialog=modal.current
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  useEffect(()=>{
    if (!product || remove || products) return
    const controller=new AbortController()
    async function load() {
      const choices=[]
      for(let page=0; ;page++) {
        const rows=await api('?section=products&page='+page,{signal:controller.signal})
        choices.push(...rows.slice(0,20).filter(item=>item.currency==='USD'))
        if (rows.length<=20) break
      }
      setProducts(choices)
    }
    load().catch(e=>{if(!controller.signal.aborted)setError(e.message)})
    return ()=>controller.abort()
  },[api,product,products,remove])

  async function submit(event) {
    event.preventDefault()
    if (saving) return
    const values=Object.fromEntries(new FormData(event.currentTarget))
    const payload={op:remove?'deleteDiscount':'saveDiscount',id:rule.id,version:rule.version}
    setError('')
    try {
      if (!remove) {
        if (product) payload.product_id=Number(values.product)
        else payload.code=values.code.trim().toUpperCase()
        if (fixed) payload.fixed_cents=usdCents(values.amount)
        else payload.percent_off=Number(values.amount)
        payload.minimum_cents=Number(values.minimum)===0 ? 0 : usdCents(values.minimum)
        payload.use_limit=values.limit ? Number(values.limit) : null
        payload.enabled=!!values.enabled
        payload.starts_at=new Date(values.start).toISOString()
        payload.expires_at=new Date(values.end).toISOString()
        if (payload.starts_at>=payload.expires_at) throw Error('End time must be later than start time.')
      }
      setSaving(true)
      await api('',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
      refresh(!rule.id)
    } catch(e) {
      setSaving(false)
      setError(e.message)
    }
  }
  return <dialog className={s.editor} ref={modal} aria-labelledby="discount-title" onCancel={e=>{e.preventDefault();if(!saving)close()}}>
    <form onSubmit={submit}>
      <h2 id="discount-title">{remove?'Delete discount':rule.id?'Edit discount':'New discount'}</h2>
      {remove ? <p>Delete <b>{rule.code || rule.product_name}</b> and its usage counter? Existing orders will keep their prices.</p> : <>
        <label>Applies to
          <select value={product?'product':'code'} disabled={!!rule.id} onChange={e=>setProduct(e.target.value==='product')}>
            <option value="code">Order with promo code</option>
            <option value="product">Automatic product discount</option>
          </select>
        </label>
        {product ? <label>USD product
          <select name="product" required defaultValue={rule.product_id || ''} key={products?.length ?? -1}>
            <option value="">{!products?'Loading products…':products.length?'Select a product':'No USD products'}</option>
            {products?.map(item=><option key={item.id} value={item.id}>{item.name} · {usd(item.cents)}{item.published?'':' (draft)'}</option>)}
          </select>
        </label> : <label>Promo code<input name="code" defaultValue={rule.code} maxLength={32} pattern="[a-zA-Z0-9_\x2d]+" placeholder="SUMMER20" required/></label>}
        <div className={s.pair}>
          <label>Discount type<select value={fixed?'fixed':'percent'} onChange={e=>setFixed(e.target.value==='fixed')}>
            <option value="percent">Percentage</option><option value="fixed">Fixed USD</option>
          </select></label>
          <label>{fixed?'Amount (USD)':'Percent off'}<input key={String(fixed)} name="amount" type="number" min={fixed?'0.01':1} step={fixed?'0.01':1} max={fixed?'21474836.47':100} required
            defaultValue={fixed ? rule.fixed_cents ? (rule.fixed_cents/100).toFixed(2):'' : rule.percent_off ?? ''}/></label>
        </div>
        <div className={s.pair}>
          <label>Minimum order (USD)<input type="number" name="minimum" min="0" step="0.01" max="21474836.47" required defaultValue={((rule.minimum_cents || 0)/100).toFixed(2)}/></label>
          <label>Usage limit<input type="number" name="limit" min={Math.max(1,rule.used || 0)} max="2147483647" step="1" placeholder="Unlimited" defaultValue={rule.use_limit ?? ''}/></label>
        </div>
        <small>{product?'Applied per unit. Minimum uses the regular cart subtotal.':'Applied once after product discounts. Minimum uses the discounted subtotal.'} One use per submitted order.</small>
        <label>Starts<input type="datetime-local" name="start" required defaultValue={localTime(rule.starts_at || Date.now())}/></label>
        <label>Ends<input type="datetime-local" name="end" required defaultValue={localTime(rule.expires_at || Date.now()+7*86400000)}/></label>
        <small>Times shown in {date.resolvedOptions().timeZone}</small>
        <label className={s.check}><input type="checkbox" name="enabled" defaultChecked={rule.enabled ?? true}/> Enabled</label>
      </>}
      {error && <p role="alert">{error}</p>}
      <div className={s.actions}>
        <button type="button" className={s.light} disabled={saving} onClick={close}>Cancel</button>
        <button disabled={saving || (!remove && product && !products?.length)} className={remove?s.danger:''}>{saving?'Saving…':remove?'Delete permanently':'Save discount'}</button>
      </div>
    </form>
  </dialog>
}

export default function Discounts({rows,api,refresh}) {
  const [editor,setEditor]=useState(null)
  return <>
    <div className={s.bar}>
      <span>Product sales and order promo codes</span>
      <button onClick={()=>setEditor({rule:{}})}>+ New discount</button>
    </div>
    {!rows.length && <p className={s.blank}>No discounts yet.</p>}
    {rows.map(rule=><div className={s.row} key={rule.id}>
      <div className={s.info}>
        <b>{rule.code || rule.product_name}</b>
        <small>{rule.code?'Promo code':'Product sale'} · {rule.percent_off ? rule.percent_off+'%' : usd(rule.fixed_cents)} off</small>
        <small>{date.format(new Date(rule.starts_at))} – {date.format(new Date(rule.expires_at))}</small>
        <small>Minimum {usd(rule.minimum_cents)} · {rule.used} / {rule.use_limit ?? 'unlimited'} uses</small>
      </div>
      <span className={s.badge} data-tone={rule.status==='Active'?'green':rule.status==='Scheduled'?'blue':'amber'}>{rule.status}</span>
      <div className={s.actions}>
        <button className={s.light} onClick={()=>setEditor({rule})}>Edit</button>
        <button className={s.remove} onClick={()=>setEditor({rule,remove:true})}>Delete</button>
      </div>
    </div>)}
    {editor && <DiscountEditor {...editor} api={api} close={()=>setEditor(null)} refresh={refresh}/>}
  </>
}
