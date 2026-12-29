'use client'

import {useEffect, useRef, useState} from 'react'
import Image from 'next/image'
import {Wordmark} from '../store-frame'
import {LayoutDashboard,Blocks,PackageOpen,TicketPercent,ReceiptText,Users,ArrowUpRight,RefreshCw,Menu,X,ChevronRight,Search,Plus,PackageCheck,Store} from 'lucide-react'
import {MessagesSquare,ListChecks} from 'lucide-react'
import AISettings,{aiAdmin} from './ai'
import {Sparkles} from 'lucide-react'
import Feedback from './feedback'
import {Truck} from 'lucide-react'
import Fulfillment from './fulfillment-panel'
const glyphs=[LayoutDashboard,Blocks,PackageOpen,Truck,TicketPercent,ReceiptText,Users,MessagesSquare,ListChecks,Sparkles]
import {currencyOf, money, price, usdCents} from '../money.mjs'
import {orderNumber, statusColor} from '../profile/order-info.mjs'
import CJ from './cj-panel'
import Discounts from './discounts'
import s from './panel.module.css'

const sections = ['Dashboard','Products','CJ','Fulfillment','Discounts','Orders','Customers','Feedback','Specs','ShopMix AI']
const sectionLabel=name=>name==='CJ'?'CJ import':name==='Fulfillment'?'CJ Fulfillment':name
const statuses = ['Pending confirmation','Confirmed','Processing','Shipped','Out for delivery','Delivered','Cancelled','Returned']
const date = new Intl.DateTimeFormat('en-GB',{dateStyle:'medium'})
const messages = {
  '23505':'That product URL is already in use.',
  '23503':'This product is in a cart. Unpublish it instead.',
  PT409:'This record has changed. Close the editor and refresh before trying again.'
}

async function api(url, options) {
  const res = await fetch('/auth/admin'+url, {cache:'no-store',...options})
  if (res.status===401 || res.status===403) {
    location.replace(res.status===401 ? '/login' : '/')
    throw Error('Access denied.')
  }
  const data = await res.json()
  if (url.startsWith('?section=discounts') && res.status===404) throw Error('Apply the discounts migration to enable this section.')
  if (res.status===422 && data.error) throw Error(data.error)
  if (options?.body && JSON.parse(options.body).op==='saveDiscount') {
    if (data.code==='23505') throw Error('This code or product already has a discount. Edit the existing rule.')
    if (data.code==='23514') throw Error('Check the discount, dates, minimum and usage limit.')
  }
  if (res.status===404 && url.startsWith('?section=cj')) throw Error('Apply the CJ import migration to enable this section.')
  if (!res.ok) throw Error(data.error || messages[data.code] || 'Request failed. Refresh and check the latest data.')
  return data
}

function Badge({status}) {
  return <span className={s.badge} data-tone={statusColor(status)}>{status}</span>
}

function Dashboard({data,go}){
  const drafts=data.products-data.published
  const [sample,setSample]=useState([])
  useEffect(()=>{
    const controller=new AbortController()
    api('?section=products&page=0',{signal:controller.signal})
      .then(rows=>{if(!controller.signal.aborted)setSample(rows.slice(0,5))})
      .catch(()=>{if(!controller.signal.aborted)setSample(null)})
    return ()=>controller.abort()
  },[])
  const summary=[
    ['Orders',data.orders,data.pending+' pending',ReceiptText],
    ['Customers',data.customers,'All profiles',Users]
  ]
  return <>
    <div className={s.console}>
      <div className={s.inventory}>
        <div className={s.dial} style={{'--portion':(100*data.published/(data.products||1))+'%'}}><strong>{data.products}</strong>Products</div>
        <div><small>Catalog overview</small><h2>{drafts} in draft</h2>
          <p>{data.published} published</p>
          <button onClick={()=>go('Products')}>Review catalog <ArrowUpRight/></button>
        </div>
      </div>
      <div className={s.stats}>{summary.map(([name,value,detail,Icon])=>
      <button key={name} onClick={()=>go(name)}>
        <span><Icon/>{name}<ArrowUpRight/></span><strong>{value.toLocaleString('en-US')}</strong><small>{detail}</small>
      </button>
    )}</div>
    </div>
    <div className={s.workspace}>
      <section className={s.stock}>
        <div className={s.bar}><h2>Product overview</h2><button className={s.light} onClick={()=>go('Products')}>View all <ChevronRight/></button></div>
        {sample?.map(item=><button key={item.id} onClick={()=>go('Products',0,item.name)}><Image src={'/'+item.photo} width={110} height={110} alt=""/>
          <span><b>{item.name}</b><small>{item.category.split(' > ').at(-1)}</small></span>
          <span className={s.badge} data-tone={item.published?'green':'amber'}>{item.published?'Live':'Draft'}</span>
          <b>{price(item)}</b></button>)}
        {!sample?.length&&<p>{sample?(data.products?'Loading products…':'No products yet.'):'Open Products to retry.'}</p>}
      </section>
      <div className={s.operations}>
      <section className={s.activity}>
        <div className={s.bar}><h2>Recent orders</h2><button className={s.light} onClick={()=>go('Orders')}>All orders <ChevronRight/></button></div>
        <OrderList rows={data.recent}/>
      </section>
      <section className={s.tasks}>
        <h2>Quick actions</h2>
        <button onClick={()=>go('Products')}><Blocks/>Manage products<ChevronRight/></button>
        <button onClick={()=>go('CJ')}><PackageOpen/>Import from CJ<ChevronRight/></button>
        <button onClick={()=>go('Discounts')}><TicketPercent/>Manage discounts<ChevronRight/></button>
      </section>
      </div>
    </div>
  </>
}

function OrderList({rows,edit}) {
  if (!rows.length) return <div className={s.blank}><PackageCheck/><b>No orders yet</b><p>New orders will appear here.</p></div>
  return rows.map(order=><div className={s.row} key={order.id}>
    <div className={s.info}><b>{orderNumber(order.id)} · {order.recipient}</b>
      <small>{date.format(new Date(order.created_at))}</small></div>
    <Badge status={order.status}/>
    <b>{money(order.details?.total ?? order.total, currencyOf(order.details ?? order))}</b>
    {edit && <button className={s.light} onClick={()=>edit(order)}>Manage</button>}
  </div>)
}

function ProductFields({item,photos}) {
  const legacy = item.id && currencyOf(item)==='AZN'
  const [photo,setPhoto]=useState(item.photo || photos[0])
  return <>
    <label>Product name<input required name="name" defaultValue={item.name} maxLength={160} pattern=".*\S.*"/></label>
    <label>URL slug<input required name="slug" defaultValue={item.slug} maxLength={120} pattern="[a-z0-9]+(\x2d[a-z0-9]+)*" placeholder="wireless-headphones"/></label>
    <div className={s.pair}>
      <label>Category<input required name="category" defaultValue={item.category} maxLength={80} pattern=".*\S.*"/></label>
      <label>Price (USD)<input required={!legacy} type="number" name="price" min="0.01" max="21474836.47" step="0.01" defaultValue={item.id && !legacy ? (item.cents/100).toFixed(2) : ''}/></label>
    </div>
    {legacy && <p>Current price: {price(item)}. Enter a new USD price to sell in the US, or leave it blank to keep the existing AZN price.</p>}
    <div className={s.photo}>
      <Image alt="Selected product" src={'/'+photo} width={120} sizes="76px" height={120}/>
      <label>Product image<select required name="photo" value={photo} onChange={e=>setPhoto(e.target.value)}>
        {photos.map(file=><option key={file}>{file}</option>)}
      </select></label>
    </div>
    <label className={s.check}><input type="checkbox" name="published" defaultChecked={item.published}/> Published in store</label>
  </>
}

function OrderFields({item}) {
  const currency=currencyOf(item.details)
  return <>
    <div className={s.summary}>
      <b>{item.recipient}</b>
      <p>{item.phone}</p><p>{item.address}</p>
      <small>{item.id}</small>
    </div>
    {(Array.isArray(item.details.items) ? item.details.items : []).map(line=><div className={s.line} key={line.id}>
      <span>{line.qty} × {line.name}</span><b>{money(line.qty*line.cents,currency)}</b>
    </div>)}
    <div className={s.line}><span>Delivery</span>{money(item.details.delivery,currency)}</div>
    <div className={s.line}><span>Discount</span>{money(item.details.discount,currency)}</div>
    <div className={s.line}><b>Order total</b><b>{money(item.details.total,currency)}</b></div>
    <label>Order status<select name="status" defaultValue={item.status} required>
      {!statuses.includes(item.status) && <option disabled>{item.status}</option>}
      {statuses.map(status=><option key={status}>{status}</option>)}
    </select></label>
  </>
}

function Editor({item,op,photos,close,saved}) {
  const dialog=useRef(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  useEffect(()=>{
    const el=dialog.current
    el.showModal()
    return ()=>el.close()
  },[])
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const fields=new FormData(event.currentTarget)
    const payload={op,id:item.id,version:item.version}
    if (op==='status') payload.status=fields.get('status')
    if (op==='create' || op==='update') {
      for (const key of ['name','slug','category','photo']) payload[key]=fields.get(key).trim()
      const input=fields.get('price')
      if (input || !item.id || currencyOf(item)!=='AZN') {
        try { payload.cents=usdCents(input) } catch (e) { return setError(e.message) }
        payload.currency='USD'
      }
      payload.published=fields.has('published')
    }
    setBusy(true)
    setError('')
    try {
      await api('',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
      saved(op)
    } catch (e) {
      setBusy(false)
      setError(e.message)
    }
  }
  const title=op==='status' ? 'Order '+orderNumber(item.id) :
    {create:'Add product',update:'Edit product',delete:'Delete product'}[op]
  return <dialog ref={dialog} className={s.editor} aria-labelledby="editor-title" onCancel={e=>{e.preventDefault();if(!busy) close()}}>
    <form onSubmit={submit}>
      <h2 id="editor-title">{title}</h2>
      {op==='delete' ? <p>Delete <b>{item.name}</b> permanently? This also removes it from wishlists. Existing order records are preserved.</p>
        : op==='status' ? <OrderFields item={item}/> : <ProductFields item={item} photos={photos}/>}
      {error && <p role="alert">{error}</p>}
      <div className={s.actions}>
        <button type="button" disabled={busy} className={s.light} onClick={close}>Cancel</button>
        <button disabled={busy} className={op==='delete'?s.danger:''}>{busy?'Saving…':op==='delete'?'Delete permanently':op==='create'?'Add product':'Save changes'}</button>
      </div>
    </form>
  </dialog>
}

export default function Admin({photos,initialSection='Dashboard'}) {
  const [query,setQuery]=useState('')
  const [visibility,setVisibility]=useState('All')
  const drawer=useRef(null)
  const [section,setSection]=useState(initialSection)
  const [page,setPage]=useState(0)
  const [revision,setRevision]=useState(0)
  const [data,setData]=useState(null)
  const [editor,setEditor]=useState(null)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  useEffect(()=>{
    const controller=new AbortController()
    const restore=e=>{if(e.persisted)location.reload()}
    window.addEventListener('pageshow',restore)
    const request=section==='ShopMix AI'?aiAdmin({},controller.signal):api('?section='+section.toLowerCase()+'&page='+page,{signal:controller.signal})
    request
      .then(result=>{if(!controller.signal.aborted)setData(result)})
      .catch(e=>{if(!controller.signal.aborted)setError(e.message)})
    return ()=>{controller.abort();window.removeEventListener('pageshow',restore)}
  },[section,page,revision])

  function go(next,number=0,search='') {
    drawer.current?.close()
    setQuery(search)
    setVisibility('All')
    setError('')
    setNotice('')
    setData(null)
    setSection(next)
    setPage(number)
    setRevision(n=>n+1)
  }
  function saved(op) {
    setEditor(null)
    go(section,op==='create'?0:op==='delete' && data.length===1?Math.max(0,page-1):page)
    setNotice({create:'Product added.',update:'Product updated.',delete:'Product deleted.',status:'Order status updated.'}[op])
  }
  const searchable=['Products','Orders','Customers'].includes(section)
  const needle=query.trim().toLowerCase()
  const rows=Array.isArray(data)?data.slice(0,20).filter(item=>{
    if(!searchable)return true
    if(section==='Products'&&visibility!=='All'&&item.published!==(visibility==='Live'))return false
    return !needle||[item.name,item.category,item.email,item.first_name,item.last_name,item.recipient,item.id,item.phone,section==='Orders'?orderNumber(item.id):''].join(' ').toLowerCase().includes(needle)
  }):[]
  const navigation=<div className={s.sideNav}>
    <Wordmark/>
    <small>Store management</small>
    {sections.map((name,i)=>{
      const Glyph=glyphs[i]
      return <button key={name} aria-pressed={section===name} onClick={()=>go(name)}>
        <Glyph/>{sectionLabel(name)}
      </button>
    })}
    <a href="/profile"><Users/>My account</a>
    <a href="/"><Store/>View store<ArrowUpRight/></a>
  </div>
  return <div className={s.admin}>
    <div className={s.sidebar}>{navigation}</div>
    <dialog className={s.mobileNav} ref={drawer}>
      <button aria-label="Close menu" className={s.closeNav} onClick={()=>drawer.current.close()}><X/></button>
      {navigation}
    </dialog>
    <main className={s.layout}>
      <div className={s.adminHead}>
        <button aria-label="Open admin menu" onClick={()=>drawer.current.showModal()}><Menu/></button>
        <span>Workspace</span><ChevronRight/>{sectionLabel(section)}
        <a href="/">View store <ArrowUpRight/></a>
      </div>
      <div className={s.content} key={section}>
        <div className={s.bar}>
          <h1>{sectionLabel(section)}</h1>
          <div className={s.actions}>
            {section!=='Fulfillment'&&<button onClick={()=>go('Fulfillment')}><Truck size={17}/> CJ Fulfillment</button>}
            {section!=='Feedback'&&<button onClick={()=>go('Feedback')}><MessagesSquare size={17}/> Reviews &amp; feedback</button>}
            <button className={s.light} onClick={()=>go(section,page)}><RefreshCw size={15}/> Refresh</button>
            {section==='Products' && <button onClick={()=>setEditor({op:'create',item:{}})}><Plus/> Add product</button>}
          </div>
        </div>
        {notice && <p role="status">{notice}</p>}
        {error ? <p role="alert">{error}</p> : !data ? <p role="status">Loading {section.toLowerCase()}…</p> : <>
          {searchable&&<div className={s.filter}>
            <label><Search/><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search this page" aria-label="Search this page"/></label>
            {section==='Products'&&<select aria-label="Visibility" value={visibility} onChange={e=>setVisibility(e.target.value)}>
              <option>All</option><option>Live</option><option>Draft</option>
            </select>}
            <span>{rows.length} shown</span>
          </div>}
          {section==='ShopMix AI'&&<AISettings initial={data}/>}
          {section==='Dashboard' && <Dashboard data={data} go={go}/>}
          {section==='Fulfillment'&&<Fulfillment initial={data} api={api}/>}
          {['Feedback','Specs'].includes(section)&&<Feedback rows={rows} editingSpecs={section==='Specs'} api={api} refresh={()=>go(section,page)}/>}
          {section==='Orders' && <OrderList rows={rows} edit={item=>setEditor({op:'status',item})}/>}
          {section==='Discounts' && <Discounts rows={rows} api={api} refresh={first=>go('Discounts',first?0:page)}/>}
          {section==='CJ' && <CJ rows={rows} api={api} refresh={()=>go('CJ',page)}/>}
          {section==='Products'&&rows.length>0&&<div className={s.columns}><span>Product</span><span>Status</span><span>Price</span><span>Actions</span></div>}
          {section==='Products' && rows.map(item=><div className={s.productRow} key={item.id}>
            <Image src={'/'+item.photo} width={112} sizes="56px" height={112} alt=""/>
            <div className={s.info}><b>{item.name}</b><small>{item.category}</small>
              {item.description && <details><summary>Description &amp; SEO</summary>
                <p>{item.description}</p><b>{item.seo_title}</b><p>{item.seo_description}</p>
              </details>}
            </div>
            <span className={s.badge} data-tone={item.published?'green':'amber'}>{item.published?'Live':'Draft'}</span>
            <b>{price(item)}</b>
            <div className={s.actions}>
              <button className={s.light} onClick={()=>item.photo.startsWith('cj-image/') ? go('CJ') : setEditor({op:'update',item})}>{item.photo.startsWith('cj-image/')?'Manage in CJ':'Edit'}</button>
              <button className={s.remove} onClick={()=>setEditor({op:'delete',item})}>Delete</button>
            </div>
          </div>)}
          {section==='Customers' && rows.map(item=><div className={s.row} key={item.user_id}>
            <div className={s.info}><b>{[item.first_name,item.last_name].join(' ').trim() || 'Customer'}</b>
              <small>{item.email}</small></div>
            <span>{item.phone}</span><span className={s.badge}>{item.orders} {item.orders===1?'order':'orders'}</span>
          </div>)}
          {['Customers','Products'].includes(section) && !rows.length && <p className={s.blank}>{query||visibility!=='All'?'No matches on this page.':'No '+section.toLowerCase()+' yet.'}</p>}
          {Array.isArray(data) && (page>0 || data.length>20) && <div className={s.bar}>
            <button disabled={!page} onClick={()=>go(section,page-1)}>Previous</button>
            Page {page+1}
            <button disabled={data.length<=20} onClick={()=>go(section,page+1)}>Next</button>
          </div>}
        </>}
      </div>
    </main>
    {editor && <Editor {...editor} photos={photos} close={()=>setEditor(null)} saved={saved}/>}
  </div>
}
