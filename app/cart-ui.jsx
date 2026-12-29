'use client'
import {useEffect,useRef,useState} from 'react'
import Image from './store-image'

import {resumeCart} from './(purchase)/resume-cart.mjs'
import {Feature} from './store-frame'
import ProductPrice from './product-price'
import {money, guestPrices, isUsdQuote} from './money.mjs'
const variants = {1:'Black · Wireless headphones',2:'White · EU 42',4:'Face serum · 30 ml'}
const normalize = items => Object.fromEntries(items.map(x=>[x.id,x.qty]))
const empty = {currency:'USD',saved:[],items:[],subtotal:0,total:0,delivery:0,discount:0,code:''}

function guestCart(products, bag) {
  const lines = products.filter(p=>Number.isInteger(bag?.[p.id]) && bag[p.id]>0)
    .map(p=>({...p,qty:Math.min(99,bag[p.id])}))
  const items=guestPrices(lines.filter(item=>item.currency==='USD'))
  const saved=lines.filter(item=>item.currency!=='USD')
  const subtotal = items.reduce((sum,x)=>sum+x.cents*x.qty,0)
  return {...empty,items,saved,subtotal,total:subtotal}
}

export async function request(payload) {
  const res = await fetch('/auth/cart',payload ? {
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)
  } : {cache:'no-store'})
  if (!payload && res.status===401) return {guest:true}
  if (!res.ok) throw Object.assign(Error('Cart unavailable'),{status:res.status})
  const data=await res.json()
  if (data.guest || payload?.op==='submit' || isUsdQuote(data)) return data
  if (!data.currency && Array.isArray(data.items)) return {...empty,saved:data.items}
  throw Error('Unsupported cart currency')
}

export function useCart(products, cartPage) {
  const [data,setData] = useState(empty)
  const [guest,setGuest] = useState(false)
  const [busy,setBusy] = useState(true)
  const [error,setError] = useState('')
  const [pending,setPending] = useState(null)
  const lock = useRef(false)

  useEffect(()=>{
    let active = true
    async function load() {
      try {
        const remote = await request()
        if (!active) return
        const params = new URLSearchParams(location.search)
        const resume = cartPage && params.has('resume')
        let cart = remote
        let local = empty
        try { local = guestCart(products,JSON.parse(localStorage.cart || '{}')) } catch {}
        setGuest(!!remote.guest)
        if (remote.guest) cart = local
        else if (cartPage && (local.items.length || local.saved.length)) {
          const selected=normalize([...local.items,...local.saved])
          if (resume) {
            cart = await resumeCart(remote,localStorage,request,selected)
          } else setPending({snapshot:localStorage.cart,selected})
        }
        if (!active) return
        setData(cart)
        if (resume && remote.guest) {
          history.replaceState(null,'','/cart')
          return
        }
        if (resume && sessionStorage.cartPromo) {
          const code = sessionStorage.cartPromo
          sessionStorage.removeItem('cartPromo')
          try { setData(await request({op:'quote',code})) }
          catch { setError('Code unavailable. Check the minimum order, dates and usage limit.') }
        }
        else if (cartPage && cart.items.length && (resume || params.has('checkout'))) {
          sessionStorage.removeItem('checkoutPromo')
          location.replace(remote.guest ? '/auth/google?next=checkout' : '/checkout')
          return
        }
        if (resume) history.replaceState(null,'','/cart')
      } catch {
        if(active) setError('Could not load the cart. Please refresh.')
      } finally {
        if(active) setBusy(false)
      }
    }
    const restore = e=>{if(e.persisted) location.reload()}
    load()
    window.addEventListener('pageshow',restore)
    return ()=>{active=false;window.removeEventListener('pageshow',restore)}
  },[products,cartPage])

  const [removed,setRemoved]=useState(null)
  async function change(payload, destination) {
    if (busy || lock.current) return
    lock.current=true
    setBusy(true)
    setError('')
    try {
      let next
      if (guest) {
        const bag=normalize([...data.items,...data.saved])
        bag[payload.id]=payload.op==='add' ? (bag[payload.id]||0)+payload.qty : payload.qty
        next=guestCart(products,bag)
        localStorage.cart=JSON.stringify(normalize([...next.items,...next.saved]))
      } else {
        if (payload.op==='merge') {
          if (localStorage.cart!==pending.snapshot) throw Error('Cart changed')
          next=await resumeCart(data,localStorage,body=>request({...body,code:data.code}),pending.selected)
          setPending(null)
        } else next=await request({...payload,code:payload.code ?? data.code})
        if (data.code && !next.code && payload.op!=='quote') setError('The promo code no longer applies to your cart.')
      }
      setRemoved(payload.op==='set'&&payload.qty===0?data.items.find(x=>x.id===payload.id):null)
      setData(next)
      if (destination) location.assign(destination)
    } catch {
      setError(payload.op==='quote' ? 'Code unavailable. Check the minimum order, dates and usage limit.' :
        'Cart update failed. Please refresh and try again.')
    } finally {
      setBusy(false)
      lock.current=false
    }
  }
  const count=data.items.reduce((sum,x)=>sum+x.qty,0)
  const add=(product,qty=1,buy=false)=>change({op:'add',id:product.id,qty},buy?'/cart?checkout=1':'/cart')
  return {data,guest,busy,error,pending,count,change,add,removed}
}

function Line({item:x,change,busy}) {
  const href='/product/'+x.slug
  const set=qty=>change({op:'set',id:x.id,qty})
  return <div className="cartLine">
    <a href={href}><Image width={224} sizes="90px" height={224} src={'/'+x.photo} alt={x.name}/></a>
    <div className="cartInfo">
      <a href={href}>{x.name}</a><span>{variants[x.id]||x.category}</span>
      <span><ProductPrice item={x}/> each</span>
    </div>
    <b>{money(x.cents*x.qty,x.currency)}</b>
    <div className="lineControls">
    <div className="cartQty">
      <button disabled={busy||x.qty<=1} aria-label={'Decrease '+x.name} onClick={()=>set(x.qty-1)}>−</button>
      {x.qty}
      <button disabled={busy||x.qty>=99} aria-label={'Increase '+x.name} onClick={()=>set(x.qty+1)}>+</button>
    </div>
    <button className="cartRemove" disabled={busy} onClick={()=>set(0)}>Remove</button></div>
  </div>
}

export function ShoppingCart({state}) {
  const {data,guest,busy,error,pending,count,change}=state
  const [code,setCode]=useState('')
  const label=count+(count===1?' item':' items')
  const signIn='/auth/google?next=cart'
  if(!state.removed && !busy && !error && !pending && !count && !data.saved?.length) return <Feature image="003e566d8cc48d50" tag="YOUR BAG" title="Room for more.">
    <p>Your cart is empty. Explore our everyday edit.</p>
    <a href="/" className="btn">Explore products</a>
  </Feature>
  return <section className="cartSpace">
    <div className="lineTitle"><h1>Shopping bag</h1><a href="/wishlist">View saved items →</a></div>
    {error && <div role="alert" className="wishError">{error} <a href="/cart">Refresh cart</a></div>}
    {state.removed&&<div className="undoLine" role="status">{state.removed.name} removed
      <button disabled={busy} onClick={()=>change({op:'set',id:state.removed.id,qty:state.removed.qty})}>Undo</button>
    </div>}
    {pending && <button className="mergeCart" disabled={busy} onClick={()=>change({op:'merge'})}>Include items saved on this device</button>}
    {data.saved?.length>0 && <div className="cartBox">
      <h2>Saved for later</h2>
      <p>These items need a USD price and are excluded from checkout.</p>
      {data.saved.map(x=><div key={x.id}>
        <a href={'/product/'+x.slug}>{x.qty} × {x.name} · <ProductPrice item={x}/> each</a>{' '}
        <button className="cartRemove" disabled={busy} onClick={()=>change({op:'set',id:x.id,qty:0})}>Remove</button>
      </div>)}
    </div>}
    {!count ? <div className="cartBox" role="status">{busy?'Loading cart…':error?'Cart unavailable':data.saved?.length?'No items ready for checkout.':'Your cart is empty.'}</div> : <>
      <span aria-live="polite">{label} in your cart</span>
      <div className="cartLayout">
        <div className="cartBox">
          <h2>Items in your bag</h2>
          {data.items.map(x=><Line item={x} key={x.id} {...{change,busy}}/>)}
        </div>
        <div className="cartBox cartSummary">
          <h2>Order summary</h2>
          <details open={Boolean(data.code)}><summary>Have a promo code?</summary>
          <form onSubmit={e=>{e.preventDefault()
            if (guest) {
              sessionStorage.cartPromo=code.trim()
              location.assign(signIn)
            } else change({op:'quote',code:code.trim()})}}>
            <label htmlFor="promo">Promo code</label>
            <div><input id="promo" value={code} placeholder="Enter code" maxLength={32} onChange={e=>setCode(e.target.value)}/>
            <button disabled={busy||!code.trim()}>Apply</button></div>
            {guest && <p>Sign in to apply a promo code.</p>}
          </form></details>
          {data.code && <div>{data.code} <button className="plain" onClick={()=>{setCode('');change({op:'quote',code:''})}}>Remove code</button></div>}
          <div>Subtotal ({label}) <b>{money(data.subtotal,data.currency)}</b></div>
          <div>Shipping <b>{data.delivery===0 ? "Free" : money(data.delivery,data.currency)}</b></div>
          <div>Discount <b>{data.discount?'−':''}{money(data.discount,data.currency)}</b></div>
          <div className="cartTotal">Total <strong>{money(data.total,data.currency)}</strong></div>
          <p>Free US shipping.</p>
          <button disabled>Checkout is paused</button>
        </div>
      </div>
    </>}
    <a className="continue" href="/">← Continue shopping</a>
  </section>
}
