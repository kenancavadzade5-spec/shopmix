'use client'
import {useContext,useState} from 'react'
import {useRouter} from 'next/navigation'
import {Purchase} from '../purchase'
import {money} from '../../money.mjs'
import s from '../purchase.module.css'

export default function Checkout(){
  const {quote,profile,draft,setDraft}=useContext(Purchase)
  const router=useRouter()
  const [error,setError]=useState('')
  const [saving,setSaving]=useState(false)
  const [useSaved,setUseSaved]=useState(!!draft?.saved)
  const values=draft || profile
  function field(name,label,autoComplete,placeholder,maxLength=60){
    return <label>{label}<input name={name} autoComplete={autoComplete} placeholder={placeholder}
      defaultValue={values[name]} maxLength={maxLength} required={name!=='unit'}
      type={name==='phone'?'tel':'text'} pattern={name==='unit'?undefined:'.*\\S.*'}/></label>
  }
  async function review(event){
    event.preventDefault()
    if(saving) return
    const fields=Object.fromEntries(new FormData(event.currentTarget))
    for(const key in fields) fields[key]=fields[key].trim()
    const phone=fields.phone.replace(/[ ()-]/g,'')
    const recipient=fields.first_name+' '+fields.last_name
    const address=useSaved ? profile.address.trim() : [fields.street,fields.unit,fields.city,fields.region,fields.zip,fields.country].filter(Boolean).join(', ')
    if(!/^[+]?[0-9]{7,15}$/.test(phone)) return setError('Enter a phone number with 7 to 15 digits.')
    if(address.length<5) return setError('Please enter a complete address.')
    if(address.length>400) return setError('Shorten your shipping address to 400 characters.')
    setSaving(true)
    setError('')
    if(fields.save){
      try {
        const result=await fetch('/auth/profile',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({address})})
        if(!result.ok) throw Error()
      } catch {
        setSaving(false)
        return setError('Could not save the address. Retry or uncheck Save to continue.')
      }
    }
    setSaving(false)
    setDraft({...fields,phone,recipient,address})
    router.push('/payment')
  }
  return <form className={s.stack} onSubmit={review}>
    <div className={s.card}>
      <h2>Contact information</h2>
      <label>Email address<input type="email" value={profile.email} readOnly/></label>
      {field('phone','Phone number','tel','Enter phone number',30)}
    </div>
    <div className={s.card}>
      <h2>Shipping address</h2>
      <div className={s.pair}>
        {field('first_name','First name','given-name','First name',59)}
        {field('last_name','Last name','family-name','Last name')}
      </div>
      {profile.address && <label className={s.check}>
        <input type="checkbox" name="saved" checked={useSaved} onChange={event=>setUseSaved(event.target.checked)}/>
        Use saved address: {profile.address}
      </label>}
      {!useSaved && <>
      {field('country','Country / Region','country-name','Enter country')}
      {field('street','Street address','address-line1','Street and house number',180)}
      {field('unit','Apartment, suite, etc. (optional)','address-line2','Apartment or unit')}
      <div className={s.pair}>
        {field('city','City','address-level2','Enter city')}
        {field('region','State / Region','address-level1','Enter state or region')}
      </div>
      {field('zip','ZIP / Postal code','postal-code','Enter postal code',20)}
      <label className={s.check}><input type="checkbox" name="save" defaultChecked={!!draft?.save}/> Save this address to my profile for future orders</label>
      </>}
    </div>
    <div className={s.card}>
      <h2>Delivery method</h2>
      <label className={s.notice}><input type="radio" checked readOnly/> {quote.delivery===0 ? "Free US shipping" : "Standard delivery · "+money(quote.delivery,quote.currency)}
        <small>Delivery timing will be confirmed with your order.</small></label>
    </div>
    {error && <p role="alert">{error}</p>}
    <button disabled={saving}>{saving?'Preparing review…':'Continue to payment →'}</button>
    <a href="/cart">← Back to cart</a>
  </form>
}
