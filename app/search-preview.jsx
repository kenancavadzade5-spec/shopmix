'use client'
import {useState} from 'react'
import {under} from './discovery.mjs'
import Image from './store-image'
import {ArrowRight,Flame,Sparkles} from 'lucide-react'
import ProductPrice from './product-price'
import {itemLabel} from './product-tile'

export default function SearchPreview({items,matches,term,browse,recent,clearRecent,deals}){
  const [tab,setTab]=useState('Discover')
  if(!items.length)return <div className="results"><button type="button" onClick={browse}>Explore departments →</button></div>
  const latest=[...items].sort((a,b)=>b.id-a.id)
  const affordable=items.filter(x=>under(x,25)&&x.in_stock!==false)
  const tabs=['Discover',...(affordable.length?['Under $25']:[]),'New arrivals',...(recent.length?['Recent']:[])]
  const picks=tab==='Recent'?recent:tab==='New arrivals'?latest:tab==='Under $25'?affordable:items
  const visible=(term?matches:picks).slice(0,6)
  return <div className="results searchPreview">
    {term?<strong>{matches.length?matches.length+' matching product'+(matches.length===1?'':'s'):'No matches. Try a different product or department.'}</strong>:
      <div className="previewTabs">{tabs.map(t=>
        <button type="button" key={t} aria-pressed={t===tab} onClick={()=>setTab(t)}>{t}</button>)}</div>}
    <div className="previewGrid">{visible.map(item=>{
      const best=tab==='Under $25'
      return <a key={item.id} href={'/product/'+encodeURIComponent(item.slug)} title={item.name}>
        <Image src={'/'+item.photo} alt="" width={96} height={96}/>
        <div>
          {term||(!best&&tab!=='New arrivals')?<small>{itemLabel(item).category}</small>:best?
            <small className="previewHot"><Flame size={13}/>Under $25</small>:
            <small><Sparkles size={13}/>New</small>}
          <span className="previewName">{itemLabel(item).headline}</span>
          <strong><ProductPrice item={item}/></strong>
        </div>
      </a>
    })}</div>
    {!term&&tab==='Recent'?<button type="button" className="previewAll" onClick={()=>{setTab('Discover');clearRecent()}}>Clear recent items</button>:
     !term&&tab==='Under $25'?<button type="button" className="previewAll" onClick={deals}>Browse under $25 <ArrowRight size={16}/></button>:
     matches.length>0?<button className="previewAll">{term?'View all results':'View all products'} ({matches.length}) <ArrowRight size={16}/></button>:
      <button type="button" onClick={browse}>Explore departments</button>}
  </div>
}
