'use client'
import {useEffect, useRef, useState} from 'react'
import Image from 'next/image'
import {currencyOf, money} from '../money.mjs'
import {orderNumber, shipment, statusColor} from './order-info.mjs'
import s from './orders.module.css'

const date = new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short', year:'numeric'})

function Product({item,currency}) {
  const [failed, setFailed] = useState(false)
  const photo = !failed && /^(?:cj-image\/[a-z0-9_-]+|[a-z0-9_-]+\.(png|jpe?g|webp|avif))$/i.test(item.photo)
  return <div className={s.product}>
    <a href={'/product/' + encodeURIComponent(item.slug)}>
      {photo ? <Image src={'/' + item.photo} alt="" width={144} sizes="68px" height={144} onError={()=>setFailed(true)}/>
        : <span className={s.placeholder}>No image</span>}
      <span>{item.name}<small>Qty {item.qty} · {money(item.cents,currency)} each</small></span>
    </a>
    <span>{money(item.qty * item.cents,currency)}</span>
  </div>
}

export function Tracking({order}) {
  const {carrier, number, status, url} = shipment(order.details)
  return <div className={s.tracking}>
    <h4>Delivery tracking</h4>
    <p>{status ? 'Delivery status: ' + status : 'Order status: ' + order.status}</p>
    {carrier && <p>Carrier: {carrier}</p>}
    {number && <p>Tracking number: {number}</p>}
    {url && <a href={url} target="_blank" rel="noopener noreferrer">Track with carrier ↗</a>}
    {!number && !url && <p>Carrier tracking is unavailable for this order.</p>}
  </div>
}

function Order({order}) {
  const {id, created_at, status, details} = order
  const currency = currencyOf(details)
  const items = Array.isArray(details?.items) ? details.items : []
  const count = items.reduce((sum, item)=>sum + item.qty, 0)
  return <li className={s.card}>
    <div className={s.head}>
      <div>
        <h3>Order {orderNumber(id)}</h3>
        <time dateTime={created_at}>{date.format(new Date(created_at))}</time>
      </div>
      <span className={s.badge} data-tone={statusColor(status)}>{status}</span>
    </div>
    <div className={s.items}>
      {!items.length && <p>Item details unavailable.</p>}
      {items.map(item=><Product key={item.id} item={item} currency={currency}/>)}
    </div>
    <div className={s.total}>
      <span>Order total · {count} {count===1?'item':'items'}</span>
      <strong>{money(details.total,currency)}</strong>
    </div>
    <details className={s.details}>
      <summary>Order details &amp; tracking</summary>
      <div className={s.body}>
        <Tracking order={order}/>
        <dl>
          <dt>Subtotal</dt><dd>{money(details.subtotal,currency)}</dd>
          <dt>Delivery</dt><dd>{money(details.delivery,currency)}</dd>
          <dt>Discount {details.code}</dt><dd>{details.discount?'−':''}{money(details.discount,currency)}</dd>
          <dt>Total</dt><dd>{money(details.total,currency)}</dd>
        </dl>
      </div>
      <p className={s.reference}>Order reference: <span>{id}</span></p>
    </details>
  </li>
}

export default function Orders() {
  const [orders, setOrders] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(true)
  const list = useRef(null)
  const [revision, setRevision] = useState(0)
  useEffect(()=>{
    const controller = new AbortController()
    async function load() {
      try {
        const response = await fetch('/auth/cart?history=1', {cache:'no-store', signal:controller.signal})
        const rows = await response.json()
        if (controller.signal.aborted) return
        if (response.status===401 || rows?.guest) {
          setOrders(null)
          setError('session')
        } else if (!response.ok || !Array.isArray(rows)) throw Error()
        else {
          setOrders(rows)
          setError('')
        }
      } catch {
        if (!controller.signal.aborted) setError('unavailable')
      } finally {
        if (!controller.signal.aborted) setBusy(false)
      }
    }
    load()
    return ()=>controller.abort()
  }, [revision])

  // Recheck the authenticated history only while tracking is visible.
  useEffect(()=>{
    if (busy || !orders?.length || error) return
    function checkTracking() {
      if (document.visibilityState === 'visible' && list.current?.querySelector('details[open]')) {
        setBusy(true)
        setRevision(value=>value+1)
      }
    }
    const timer = setInterval(checkTracking, 60000)
    document.addEventListener('visibilitychange', checkTracking)
    return ()=>{
      clearInterval(timer)
      document.removeEventListener('visibilitychange', checkTracking)
    }
  }, [busy, orders, error])

  function refresh() {
    setBusy(true)
    setRevision(value=>value+1)
  }
  if (error==='session') return <p role="alert">Your session has expired. <a href="/login">Sign in again</a></p>
  return <div className={s.orders} aria-busy={busy}>
    <div className={s.toolbar}>
      <span role="status">{busy ? 'Checking order status…' : orders ?
        orders.length + (orders.length===1?' order':' orders') + ' · Newest first' : 'Order history'}</span>
      <button type="button" onClick={refresh} disabled={busy}>Refresh status</button>
    </div>
    {error && <p role="alert">Could not refresh your orders. {orders && 'Statuses may be out of date.'} Please try again.</p>}
    {orders?.length===0 && <div className={s.empty}>
      <Image src="/orders.svg" alt="" width={36} height={36}/>
      <h3>No orders yet</h3>
      <p>Your order details and delivery updates will appear here.</p>
      <a href="/">Start shopping →</a>
    </div>}
    {orders?.length>0 && <ul ref={list} className={s.list}>{orders.map(order=><Order order={order} key={order.id}/>)}</ul>}
  </div>
}
