'use client'
import {createContext,useEffect,useState} from 'react'
import {usePathname} from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import {request} from '../cart-ui'
import {money} from '../money.mjs'
import ProductPrice from '../product-price'
import {resumeCart} from './resume-cart.mjs'
import PolicyLinks from '../policy-links'
import s from './purchase.module.css'

export const Purchase = createContext(null)

function Summary({quote}) {
  const count=quote.items.reduce((sum,item)=>sum+item.qty,0)
  return <div className={s.card}>
    <h2>Order summary</h2>
    <p>{count} {count===1?'item':'items'}</p>
    {quote.items.map(item=><div key={item.id} className={s.product}>
      <Image src={'/'+item.photo} alt="" width={120} sizes="60px" height={120}/>
      <div>{item.name}<small>Qty {item.qty} · {item.category}</small>{item.original_cents>item.cents && <small><ProductPrice item={item}/> each</small>}</div>
      <span>{money(item.qty*item.cents,quote.currency)}</span>
    </div>)}
    <div className={s.cost}>Subtotal <span>{money(quote.subtotal,quote.currency)}</span></div>
    <div className={s.cost}>Shipping <span>{quote.delivery===0 ? "Free" : money(quote.delivery,quote.currency)}</span></div>
    <div className={s.cost}>Discount {quote.code}<span>{quote.discount?'−':''}{money(quote.discount,quote.currency)}</span></div>
    <div className={s.total}>Total <strong>{money(quote.total,quote.currency)}</strong></div>
  </div>
}

export default function PurchaseLayout({children}) {
  const payment=usePathname()==='/payment'
  const [quote,setQuote]=useState(null)
  const [profile,setProfile]=useState(null)
  const [draft,setDraft]=useState(null)
  const [error,setError]=useState('')
  const [receipt,setReceipt]=useState('')
  useEffect(()=>{
    let active=true
    async function load(){
      try {
        let cart=await request()
        if (!active) return
        if (cart.guest) return setQuote(cart)
        if (new URLSearchParams(location.search).get('resume')==='1') {
          cart=await resumeCart(cart,localStorage,request)
          if (!active) return
          history.replaceState(history.state,'',location.pathname)
        }
        if (!cart.items.length) return setQuote(cart)
        const code=sessionStorage.checkoutPromo
        let data=cart
        if (code) {
          try { data=await request({op:'quote',code}) }
          catch (err) {
            if (active && err.status===400 && sessionStorage.checkoutPromo===code)
              sessionStorage.removeItem('checkoutPromo')
            throw err
          }
        }
        const response=await fetch('/auth/profile',{cache:'no-store'})
        if (!response.ok) throw Error()
        const user=await response.json()
        if (active) {
          setProfile(user)
          setQuote(data)
        }
      } catch {
        if (active) setError('Unable to verify your account or prices. Return to your cart and check any promo code.')
      }
    }
    const restore=e=>{if(e.persisted) location.reload()}
    load()
    window.addEventListener('pageshow',restore)
    return ()=>{active=false;window.removeEventListener('pageshow',restore)}
  },[])
  return <div className={s.page}>
    <div className={s.top}><div><a href="/">ShopMix.com</a><span>Secure checkout</span></div></div>
    <main className={s.workspace}>
      <div className={s.steps}>
        <a href="/cart">✓ Cart</a>
        <Link href="/checkout" aria-current={!payment?'step':undefined}>{payment?'✓':'2'} Delivery</Link>
        <span aria-current={payment?'step':undefined}>3 Payment</span>
      </div>
      <h1>{payment?'Payment':'Checkout'}</h1>
      {receipt ? <div className={s.card} role="status">
        <h2>Order request received</h2><p>Pending confirmation · No payment taken.</p>
        Reference: {receipt}<a href="/profile?orders=1">My orders →</a>
      </div> : error ? <div role="alert">{error} <a href="/cart">Back to cart</a></div>
      : !quote ? <p role="status">Loading checkout…</p>
      : quote.guest ? <a className="btn" href={payment?'/auth/google?next=payment':'/auth/google?next=checkout'}>Sign in with Google to continue</a>
      : !quote.items.length ? <p>{quote.saved?.length?'Your saved items need USD prices.':'Your cart is empty.'} <a href="/cart">View cart</a></p>
      : <>
        <p>{payment?'Review your order. Online payment is unavailable.':'Enter your delivery information.'}</p>
        <div className={s.columns}>
          <Purchase.Provider value={{quote,profile,draft,setDraft,setReceipt}}>{children}</Purchase.Provider>
          <Summary quote={quote}/>
        </div>
      </>}
    </main>
    <div className={s.bottom}>© ShopMix.com<br/><a href="/profile?orders=1">My orders</a> · <a href="/">Continue shopping</a><PolicyLinks /></div>
  </div>
}
