'use client'
import Image from 'next/image'
import {useState} from 'react'
import {money, usdCents} from '../money.mjs'
import s from './panel.module.css'

const usd=value=>money(value,'USD')
const destinations={'90001':'Los Angeles','10001':'New York','60601':'Chicago','77001':'Houston','33101':'Miami','98101':'Seattle','99501':'Anchorage','96813':'Honolulu'}
function profit(value) {
  return value<0 ? '−'+usd(-value) : usd(value)
}

export default function CJ({rows,api,refresh}) {
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [product,setProduct]=useState(null)
  const [vid,setVid]=useState('')
  const [photo,setPhoto]=useState('')
  const [origin,setOrigin]=useState('CN')
  const [zip,setZip]=useState('')
  const [quote,setQuote]=useState(null)
  const [rate,setRate]=useState(0)
  const [sale,setSale]=useState('')
  const [existing,setExisting]=useState(null)
  const [rates,setRates]=useState({})
  const variant=product?.variants.find(v=>v.vid===vid)
  const method=quote?.methods[rate]
  const images=[...new Set([variant?.photo,...(product?.images||[])].filter(Boolean))]
  let cents
  try { cents=usdCents(sale) } catch {}
  const post=payload=>api('',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})

  async function run(action) {
    if (busy) return
    setBusy(true)
    setError('')
    try { await action() } catch(e) { setError(e.message) }
    finally { setBusy(false) }
  }
  function choose(data,v,item) {
    setVid(v.vid)
    setPhoto(item && [v.photo,...data.images].includes(item.photo) ? item.photo : v.photo || data.images[0])
    setQuote(null)
    setRate(0)
    setSale(item ? (item.cents/100).toFixed(2) : '')
  }
  function lookup(key,value,item=null) {
    run(async()=>{
      setProduct(null)
      const data=await post({op:'cjLookup',key,value})
      const first=item ? data.variants.find(v=>v.vid===item.vid) :
        key==='variantSku' ? data.variants.find(v=>v.sku===value) : data.variants[0]
      if (!first) throw Error('This variant is no longer listed by CJ.')
      setExisting(item)
      setProduct(data)
      setOrigin(item?.origin || 'CN')
      setZip(item?.zip || '')
      choose(data,first,item)
      window.scrollTo(0,0)
    })
  }
  function changeStock(op,item) {
    run(async()=>{
      await post({op,vid:item.vid,pid:item.pid,sku:item.sku,variant:item.variant,
        origin:item.origin,zip:item.zip,carrier:item.carrier,photo:item.photo,
        name:item.name,category:item.category,cents:item.cents,published:item.published,
        version:item.version})
      refresh()
    })
  }
  function calculate() {
    run(async()=>{
      setQuote(null)
      const result=await post({op:'cjQuote',vid,origin,zip})
      setQuote(result)
      setRate(0)
    })
  }
  function submit(event) {
    event.preventDefault()
    const values=new FormData(event.currentTarget)
    run(async()=>{
      if (!cents || !method || !photo || variant.cost==null) throw Error('A price, image and shipping quote are required.')
      await post({op:'cjImport',pid:product.pid,vid,photo,origin,zip,cents,cost:variant.cost,
        shipping:method.shipping,carrier:method.carrier,version:existing?.version,
        name:values.get('name'),category:values.get('category'),published:values.has('published')})
      setProduct(null)
      refresh()
    })
  }

  return <>
    <div className={s.cj}>
      <h2>Import a CJ variant</h2>
      <p>Each variant becomes a separate USD product. Customers get free US shipping.</p>
      <form className={s.search} onSubmit={e=>{
        e.preventDefault()
        const form=new FormData(e.currentTarget)
        lookup(form.get('key'),form.get('value').trim())
      }}>
        <select name="key" aria-label="Search by"><option value="pid">Product ID</option><option value="productSku">Product SKU</option><option value="variantSku">Variant SKU</option></select>
        <input required name="value" maxLength={200} placeholder="CJ ID or SKU" aria-label="CJ ID or SKU"/>
        <button disabled={busy}>Find product</button>
      </form>
      {product && <form onSubmit={submit} key={product.pid}>
        <fieldset disabled={busy}>
          <label>Variant<select value={vid} disabled={!!existing} onChange={e=>choose(product,product.variants.find(v=>v.vid===e.target.value))}>
            {product.variants.map(v=><option key={v.vid} value={v.vid}>{v.label} · {v.sku} · {usd(v.cost)}</option>)}
          </select></label>
          <div className={s.gallery}>
            {images.map((src,index)=><button key={src} type="button" aria-pressed={photo===src} onClick={()=>setPhoto(src)}>
              <Image src={'/'+src} alt={'Product image '+(index+1)} width={144} sizes="68px" height={144}/>
            </button>)}
            {!images.length && <p role="alert">No supported product images available.</p>}
          </div>
          {(!variant.photo || variant.photo!==photo) && <p role="status">
            Gallery photo. Verify the selected color, quantity and included accessories before publishing.
          </p>}
          <label>Store name<input key={vid} name="name" defaultValue={existing?.name || [product.name,variant.label].join(' · ').slice(0,160)} required maxLength={160}/></label>
          <label>Category<input name="category" required maxLength={80} defaultValue={existing?.category || product.category.slice(0,80)}/></label>
          <div className={s.pair}>
            <label>Ship from (country code)<input maxLength={2} value={origin} onChange={e=>{setOrigin(e.target.value.toUpperCase());setQuote(null)}}/></label>
            <label>US destination ZIP<input list="us-routes" inputMode="numeric" maxLength={5} value={zip} onChange={e=>{setZip(e.target.value);setQuote(null)}}/></label>
            <datalist id="us-routes">{Object.entries(destinations).map(([id,city])=><option key={id} value={id}>{city}</option>)}</datalist>
          </div>
          <button type="button" className={s.light} disabled={!/^[A-Z]{2}$/.test(origin)||!/^\d{5}$/.test(zip)} onClick={calculate}>Check stock &amp; shipping</button>
          {quote && <p>Inventory in {origin}: <b>{quote.stock}</b> units</p>}
          {quote && !method && <p role="alert">{quote.stock ? 'No US shipping rate available.' : 'No inventory available at this origin.'}</p>}
          {method && <label>US shipping per unit<select value={rate} onChange={e=>setRate(Number(e.target.value))}>
            {quote.methods.map((m,i)=><option value={i} key={i}>{m.carrier} · {usd(m.shipping)} {m.days ? '· '+m.days+' days' : ''}</option>)}
          </select></label>}
          <label>Sale price (USD)<input required type="number" step="0.01" min="0.01" max="21474836.47" value={sale} onChange={e=>setSale(e.target.value)}/></label>
          <div className={s.summary}>
            <div className={s.line}>CJ unit cost <b>{usd(variant.cost)}</b></div>
            <div className={s.line}>US shipping <b>{method ? usd(method.shipping) : 'Quote required'}</b></div>
            <div className={s.line}>Estimated profit per unit <b>{cents && method && variant.cost!=null ? profit(cents-variant.cost-method.shipping) : '—'}</b></div>
            <small>One unit to {zip}. Rates and carriers vary by ZIP. Check other destinations before publishing. Excludes discounts, payment fees and other costs.</small>
          </div>
          <label className={s.check}><input name="published" type="checkbox" defaultChecked={existing?.published}/> Publish in store</label>
          <div className={s.actions}>
            <button type="button" className={s.light} onClick={()=>setProduct(null)}>Cancel</button>
            <button disabled={!method || !cents || !photo || variant.cost==null}>{existing?'Update variant':'Import variant'}</button>
          </div>
        </fieldset>
      </form>}
      {busy && <p role="status">Checking CJ…</p>}
      {error && <p role="alert">{error}</p>}
    </div>
    <h2>Imported variants</h2>
    {!rows.length && <p className={s.blank}>No CJ variants imported yet.</p>}
    {rows.map(item=><div className={s.row} key={item.vid}>
      <Image src={'/'+item.photo} width={112} sizes="56px" height={112} alt=""/>
      <div className={s.info}>
        <b>{item.name} · {item.published?'Published':'Draft'}</b>
        <small>{item.sku} · {item.variant} · {item.stock} units in {item.origin}</small>
        <small>Cost {usd(item.cost)} + {item.carrier} to {item.zip} {usd(item.shipping)}</small>
        <small>Sale {usd(item.cents)} · Est. profit {profit(item.profit)}</small>
        <small>Stock checked {new Date(item.stock_checked_at).toLocaleString('en-US')}</small>
        <small>Freight quoted {new Date(item.quoted_at).toLocaleString('en-US')}</small>
        {rates[item.vid] && <div className={s.summary}>
          <b>US shipping · one unit from {item.origin}</b>
          <small>Saved estimates, highest first. Check live rates before publishing. Gross profit excludes fees and discounts.</small>
          {!rates[item.vid].length && <p>No saved estimates for this origin.</p>}
          {rates[item.vid].map(r=><p key={r.zip}>
            <b>{destinations[r.zip]} {r.zip} · {usd(r.shipping)}</b>
            <small>{r.carrier} {r.days && '· '+r.days+' days'} · {new Date(r.quoted_at).toLocaleDateString('en-US')}</small>
            <small>Gross profit {profit(item.cents-item.cost-r.shipping)}</small>
          </p>)}
        </div>}
      </div>
      <button className={s.light} disabled={busy} aria-expanded={!!rates[item.vid]} onClick={()=>run(async()=>{
        const data=rates[item.vid]?null:await post({op:'cjRates',vid:item.vid})
        setRates(prev=>({...prev,[item.vid]:data}))
      })}>{rates[item.vid]?'Hide rates':'US rates'}</button>
      <button className={s.light} disabled={busy} onClick={()=>changeStock('cjSync',item)}>Sync stock &amp; CJ cost</button>
      {item.published && <button className={s.light} disabled={busy} onClick={()=>changeStock('cjUnpublish',item)}>Unpublish</button>}
      <button className={s.light} disabled={busy} onClick={()=>lookup('pid',item.pid,item)}>Review &amp; update</button>
    </div>)}
  </>
}
