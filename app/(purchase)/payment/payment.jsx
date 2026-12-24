'use client'
import {useContext,useState} from 'react'
import Link from 'next/link'
import {Purchase} from '../purchase'
import {request} from '../../cart-ui'
import {money} from '../../money.mjs'
import s from '../purchase.module.css'

export default function Payment(){
  const {quote,draft,profile,setReceipt}=useContext(Purchase)
  const [status,setStatus]=useState('')
  if(!draft) return <div className={s.card}>
    <h2>Delivery details required</h2>
    <Link href="/checkout">Enter delivery details →</Link>
  </div>
  const {recipient,address,phone}=draft
  async function submit(){
    if(status) return
    setStatus('pending')
    try {
      const result=await request({op:'submit',quote,code:quote.code,recipient,address,phone})
      if(!result.id) throw Error()
      setReceipt(result.id)
      sessionStorage.removeItem('checkoutPromo')
    } catch {
      setStatus('error')
    }
  }
  return <div className={s.stack}>
    <div className={s.card}>
      <h2>Delivery details</h2>
      <div>{recipient} · {profile.email}</div>
      <p>{phone}</p><p>{address}</p>
      <p>{quote.delivery===0 ? "Free US shipping" : "Standard delivery · "+money(quote.delivery,quote.currency)}</p>
      <Link href="/checkout">Edit delivery details</Link>
    </div>
    <div className={s.card}>
      <h2>Payment method</h2>
      <div className={s.notice}>Online payment is unavailable</div>
      <p>You can send an unpaid order request for confirmation. No payment will be taken.</p>
    </div>
    {status==='error' ? <p role="alert">Unable to confirm your request. Check <a href="/profile?orders=1">My orders</a> and <a href="/cart">refresh your cart</a> before trying again.</p> :
      <button disabled={!!status} onClick={submit}>{status?'Sending request…':'Submit unpaid order request · '+money(quote.total,quote.currency)+' →'}</button>}
    <Link href="/checkout">← Back to delivery</Link>
  </div>
}
