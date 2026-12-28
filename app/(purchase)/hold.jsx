'use client'
import {useSelectedLayoutSegment} from 'next/navigation'
import {Feature,StoreHeader,StoreFooter} from '../store-frame'

// Keep both steps closed, including direct navigation and OAuth resumes.
export default function CheckoutHold() {
  const payment=useSelectedLayoutSegment()==='payment'
  return <><StoreHeader/><main className="storeMain">
    <Feature image={payment?'a1546012b272234d':'a68e34acda604d14'} tag={payment?'PAYMENT':'CHECKOUT'} title={payment?'Payments paused.':'Orders are paused.'}>
      <p>Checkout is paused. We are not accepting orders or payments. No order has been placed and no payment has been taken.</p>
      <a className="btn" href="/cart">Back to bag</a>
      <a href="/">Back to ShopMix</a>
    </Feature>
    <StoreFooter/>
  </main></>

}
