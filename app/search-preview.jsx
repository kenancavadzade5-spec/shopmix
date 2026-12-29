'use client'
import {useState} from 'react'
import Image from 'next/image'
import {ArrowRight,Flame,Sparkles} from 'lucide-react'
import ProductPrice from './product-price'
import {itemLabel} from './product-tile'

export default function SearchPreview({items,matches,term,browse}){
  const [tab,setTab]=useState('Discover')
  if(!items.length)return <div className="results"><button type="button" onClick={browse}>Explore departments →</button></div>
  const latest=[...items].sort((a,b)=>b.id-a.id)
  // Sample merchandising only. No sales ranking is available yet.
  const examples=items.filter(item=>!latest.slice(0,3).includes(item)).slice(0,6)
  const picks=tab==='New arrivals'?latest:tab==='Best sellers'?examples:[...examples.slice(0,3),...latest.slice(0,3)]
  const visible=(term?matches:picks).slice(0,6)
  return <div className="results searchPreview">
    {term?<strong>{matches.length?matches.length+' matching product'+(matches.length===1?'':'s'):'No matches. Try a different product or department.'}</strong>:
      <div className="previewTabs">{['Discover','Best sellers','New arrivals'].map(t=>
        <button type="button" key={t} aria-pressed={t===tab} onClick={()=>setTab(t)}>{t}</button>)}</div>}
    <div className="previewGrid">{visible.map(item=>{
      const best=examples.includes(item)&&tab!=='New arrivals'
      return <a key={item.id} href={'/product/'+encodeURIComponent(item.slug)} title={item.name}>
        <Image src={'/'+item.photo} alt="" width={96} height={96}/>
        <div>
          {term?<small>{itemLabel(item).category}</small>:best?
            <small className="previewHot"><Flame size={13}/>Best seller · Demo</small>:
            <small><Sparkles size={13}/>New</small>}
          <span className="previewName">{itemLabel(item).headline}</span>
          <strong><ProductPrice item={item}/></strong>
        </div>
      </a>
    })}</div>
    {matches.length>0?<button className="previewAll">{term?'View all results':'View all products'} ({matches.length}) <ArrowRight size={16}/></button>:
      <button type="button" onClick={browse}>Explore departments</button>}
  </div>
}
