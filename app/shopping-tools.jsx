'use client'
import {useEffect,useState} from 'react'
import {Bell,Share2} from 'lucide-react'
import {regularPrice} from './discovery.mjs'
import {money} from './money.mjs'

const watchKey='shopmix.priceWatch'
function readWatch(){
  const data=JSON.parse(localStorage.getItem(watchKey)||'{}')
  return data&&typeof data==='object'&&!Array.isArray(data)?data:{}
}

export function ShoppingTools({items,product,qty,add,busy}){
  const [watch,setWatch]=useState({})
  const [status,message]=useState('')
  const [sticky,show]=useState(false)
  useEffect(()=>{
    function sync(){try{setWatch(readWatch())}catch{}}
    sync()
    window.addEventListener('storage',sync)
    window.addEventListener('pageshow',sync)
    return ()=>{window.removeEventListener('storage',sync);window.removeEventListener('pageshow',sync)}
  },[])
  useEffect(()=>{
    const panel=document.querySelector('.buyPanel')
    if(!product||!panel||!window.IntersectionObserver)return
    const observer=new IntersectionObserver(([entry])=>show(entry.boundingClientRect.bottom<=0))
    observer.observe(panel)
    return ()=>observer.disconnect()
  },[product])
  if(!product){
    const drops=items.filter(x=>x.currency==='USD'&&Number.isSafeInteger(watch[x.id])&&regularPrice(x)>0&&regularPrice(x)<watch[x.id])
    return drops.length?<details className="priceDrops"><summary>Price drops on your watchlist ({drops.length})</summary>
      {drops.map(x=><a key={x.id} href={'/product/'+encodeURIComponent(x.slug)}>{x.name} · {money(regularPrice(x),'USD')} (was {money(watch[x.id],'USD')})</a>)}
    </details>:null
  }
  const watching=Number.isSafeInteger(watch[product.id])
  function toggle(){
    try{
      const next=readWatch()
      if(watching)delete next[product.id]
      else next[product.id]=regularPrice(product)
      localStorage.setItem(watchKey,JSON.stringify(next))
      setWatch(next)
      message(watching?'Price tracking stopped.':'Price drops will appear on the homepage in this browser.')
    }catch{message('Enable browser storage to watch prices.')}
  }
  async function share(){
    const url=location.origin+location.pathname
    try{
      if(navigator.share)await navigator.share({title:product.name,url})
      else{await navigator.clipboard.writeText(url);message('Product link copied.')}
    }catch(e){if(e.name!=='AbortError')message(url)}
  }
  return <>
    <div className="shoppingTools">
      {product.currency==='USD'&&regularPrice(product)>0&&<button aria-pressed={watching} onClick={toggle}><Bell size={16}/>{watching?'Watching price':'Watch price'}</button>}
      <button onClick={share}><Share2 size={16}/>Share</button>
    </div>
    <small role="status">{status}</small>
    {sticky&&product.currency==='USD'&&product.in_stock!==false&&<div className="mobileBuy">
      <span>{product.name}</span><button disabled={busy} onClick={()=>add(product,qty)}>Add to bag × {qty}</button>
    </div>}
  </>
}

export function useCatalogReturn(active,limit,setLimit){
  useEffect(()=>{
    if(!active)return
    const saved=history.state?.shopmixPosition
    if(!saved)return
    if(saved.limit>limit){setLimit(saved.limit);return}
    const frame=requestAnimationFrame(()=>{
      window.scrollTo({top:saved.y,behavior:'instant'})
      history.replaceState({...history.state,shopmixPosition:null},'')
    })
    return ()=>cancelAnimationFrame(frame)
  },[active,limit,setLimit])
  useEffect(()=>{
    if(!active)return
    function save(){
      history.replaceState({...history.state,shopmixPosition:{limit,y:window.scrollY}},'')
    }
    window.addEventListener('pagehide',save)
    return ()=>window.removeEventListener('pagehide',save)
  },[active,limit])
}
