'use client'
import {useEffect,useRef,useState} from 'react'
import Image from 'next/image'

const money = value => (value / 100).toFixed(2) + ' AZN'
const variants = {1:'Black · Wireless headphones',2:'White · EU 42',4:'Face serum · 30 ml'}
const normalize = items => Object.fromEntries(items.map(x=>[x.id,x.qty]))
const empty = {items:[],subtotal:0,total:0,delivery:0,discount:0,code:''}

function guestCart(products, bag) {
  const items = products.filter(p=>Number.isInteger(bag?.[p.id]) && bag[p.id]>0)
    .map(p=>({...p,qty:Math.min(99,bag[p.id])}))
  const subtotal = items.reduce((sum,x)=>sum+x.cents*x.qty,0)
  const delivery = items.length ? 500 : 0
  return {...empty,items,subtotal,delivery,total:subtotal+delivery}
}

async function request(payload) {
  const res = await fetch('/auth/cart',payload ? {
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)
  } : {cache:'no-store'})
  if (!res.ok) throw Error('Cart unavailable')
  return res.json()
}

export function useCart(products, cartPage) {
  const [data,setData] = useState(empty)
  const [guest,setGuest] = useState(false)
  const [busy,setBusy] = useState(true)
  const [error,setError] = useState('')
  const [checkout,setCheckout] = useState(false)
  const [receipt,setReceipt] = useState('')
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
        else if (cartPage && local.items.length) {
          if (resume) {
            cart = await request({op:'merge',items:normalize(local.items)})
            localStorage.removeItem('cart')
          } else setPending(normalize(local.items))
        }
        if (!active) return
        setData(cart)
        if (cartPage && cart.items.length && (resume || params.has('checkout'))) setCheckout(true)
        if (resume && sessionStorage.cartPromo) {
          const code = sessionStorage.cartPromo
          sessionStorage.removeItem('cartPromo')
          setCheckout(false)
          try { setData(await request({op:'quote',code})) }
          catch { setError('This code is invalid or expired.') }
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

  async function change(payload, destination) {
    if (busy || lock.current) return
    lock.current=true
    setBusy(true)
    setError('')
    try {
      let next
      if (guest) {
        const bag=normalize(data.items)
        bag[payload.id]=payload.op==='add' ? (bag[payload.id]||0)+payload.qty : payload.qty
        next=guestCart(products,bag)
        localStorage.cart=JSON.stringify(normalize(next.items))
      } else {
        next=await request({...payload,code:payload.code ?? data.code})
        if (payload.op==='merge') {
          localStorage.removeItem('cart')
          setPending(null)
        }
      }
      if (payload.op==='submit') {
        setReceipt(next.id)
        setData(empty)
        setCheckout(false)
        history.replaceState(null,'','/cart')
      } else setData(next)
      if (destination) location.assign(destination)
    } catch {
      setError(payload.op==='quote' ? 'This code is invalid or expired.' :
        payload.op==='submit' ? 'Order not confirmed. Check My orders and refresh your cart before retrying.' :
        'Cart update failed. Please refresh and try again.')
    } finally {
      setBusy(false)
      lock.current=false
    }
  }
  const count=data.items.reduce((sum,x)=>sum+x.qty,0)
  const add=(product,qty=1,buy=false)=>change({op:'add',id:product.id,qty},buy?'/cart?checkout=1':'/cart')
  return {data,guest,busy,error,checkout,setCheckout,receipt,pending,count,change,add}
}

function Line({item:x,change,busy,checkout}) {
  const href='/product/'+x.slug
  const set=qty=>change({op:'set',id:x.id,qty})
  return <div className="cartLine">
    <a href={href}><Image width={224} height={224} src={'/'+x.photo} alt={x.name}/></a>
    <div className="cartInfo">
      <a href={href}>{x.name}</a><span>{variants[x.id]||x.category}</span>
      <strong>{money(x.cents)}</strong>
    </div>
    <div className="cartQty">
      {!checkout && <button disabled={busy||x.qty<=1} aria-label={'Decrease '+x.name} onClick={()=>set(x.qty-1)}>−</button>}
      {x.qty}
      {!checkout && <button disabled={busy||x.qty>=99} aria-label={'Increase '+x.name} onClick={()=>set(x.qty+1)}>+</button>}
    </div>
    <b>{money(x.cents*x.qty)}</b>
    {!checkout && <button className="cartRemove" disabled={busy} onClick={()=>set(0)}>Remove</button>}
  </div>
}

export function ShoppingCart({state}) {
  const {data,guest,busy,error,checkout,setCheckout,receipt,pending,count,change}=state
  const [code,setCode]=useState('')
  const label=count+(count===1?' item':' items')
  const signIn='/auth/google?next=cart'
  const back=()=>{history.replaceState(null,'','/cart');setCheckout(false)}
  function submit(e) {
    e.preventDefault()
    const fields=Object.fromEntries(new FormData(e.currentTarget))
    change({op:'submit',quote:data,...fields,phone:fields.phone.replace(/[ ()-]/g,'')})
  }
  return <section className="cartSpace">
    <div><a href="/">Home</a> / <a href="/cart">Shopping cart</a>{checkout?' / Checkout':''}</div>
    <h1>{receipt?'Order request received':checkout?'Checkout':'Shopping cart'}</h1>
    {error && <div role="alert" className="wishError">{error} <a href="/cart">Refresh cart</a></div>}
    {pending && <button className="mergeCart" disabled={busy} onClick={()=>change({op:'merge',items:pending})}>Include items saved on this device</button>}
    {receipt ? <div className="cartBox">Pending confirmation · No payment taken.
      <p>Reference: {receipt}</p><a href="/profile?orders=1">My orders →</a></div> :
    !count ? <div className="cartBox" role="status">{busy?'Loading cart…':error?'Cart unavailable':'Your cart is empty.'}</div> : <>
      <span aria-live="polite">{label} in your cart</span>
      <div className="cartLayout">
        <div className="cartBox">
          <h2>Your items</h2>
          <div className="cartHead"><span>Product</span><span>Quantity</span><span>Total</span></div>
          {data.items.map(x=><Line item={x} key={x.id} {...{change,busy,checkout}}/>)}
          {checkout && <button className="plain" onClick={back}>← Edit cart</button>}
          {checkout && !guest && <form id="delivery" onSubmit={submit}>
            <h2>Delivery details</h2>
            <label>Full name<input name="recipient" autoComplete="name" minLength={2} maxLength={120} required/></label>
            <label>Phone<input name="phone" type="tel" autoComplete="tel" placeholder="+994…" pattern="[+]?[0-9]{7,15}" required/></label>
            <label>Delivery address<textarea name="address" autoComplete="street-address" minLength={5} maxLength={400} required/></label>
          </form>}
        </div>
        <div className="cartBox cartSummary">
          <h2>Order summary</h2>
          {!checkout && <form onSubmit={e=>{e.preventDefault()
            if (guest) {
              sessionStorage.cartPromo=code.trim()
              location.assign(signIn)
            } else change({op:'quote',code:code.trim()})}}>
            <label htmlFor="promo">Promo code</label>
            <div><input id="promo" value={code} placeholder="Enter code" maxLength={32} onChange={e=>setCode(e.target.value)}/>
            <button disabled={busy||!code.trim()}>Apply</button></div>
            {guest && <p>Sign in to apply a promo code.</p>}
          </form>}
          {data.code && <div>{data.code} {!checkout && <button className="plain" onClick={()=>{setCode('');change({op:'quote',code:''})}}>Remove code</button>}</div>}
          <div>Subtotal ({label}) <b>{money(data.subtotal)}</b></div>
          <div>Delivery <b>{money(data.delivery)}</b></div>
          <div>Discount <b>{data.discount?'−':''}{money(data.discount)}</b></div>
          <div className="cartTotal">Total <strong>{money(data.total)}</strong></div>
          {!checkout ? <>
            <p>Delivery cost is estimated and confirmed at checkout.</p>
            <button disabled={busy} onClick={()=>setCheckout(true)}>Proceed to checkout →</button>
          </> : guest ? <a className="btn" href={signIn}>Sign in to continue →</a> : <>
            <p>Submit a request for confirmation. No payment will be taken.</p>
            <button type="submit" form="delivery" disabled={busy}>Submit order request →</button>
          </>}
        </div>
      </div>
    </>}
    <a className="continue" href="/">← Continue shopping</a>
  </section>
}
