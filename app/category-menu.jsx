'use client'

import {useEffect,useRef,useState} from 'react'
import {matching} from './discovery.mjs'
import Image from './store-image'
import {Search} from 'lucide-react'
import ProductPrice from './product-price'

export function CategoryList({entries,items,select,focus=false}){
  const [query,setQuery]=useState('')
  const [active,setActive]=useState(entries[0]?.[0])
  const term=query.trim().toLowerCase()
  const matches=term?matching(items,term):items.filter(item=>item.category===active)
  function move(e){
    if(!['ArrowDown','ArrowUp'].includes(e.key))return
    e.preventDefault()
    const choices=[...e.currentTarget.querySelectorAll('input,button,a')].filter(el=>el.getClientRects().length)
    const next=choices.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)
    choices[(next+choices.length)%choices.length].focus()
  }
  return <div className="categoryList" onKeyDown={move}>
    <label className="searchAgain"><Search size={18}/>
      <input type="search" autoFocus={focus} aria-label="Search product" placeholder="Search product"
        value={query} onChange={e=>setQuery(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter'&&term)e.currentTarget.closest('.categoryList').querySelector('a')?.click()}}/>
    </label>
    <div className={!term&&items.length?'categoryBrowser':undefined}>
    {!term&&<div className="categoryChoices">{entries.map(entry=>
      <button key={entry[0]} onClick={()=>select(entry)} data-active={active===entry[0]}
        onMouseEnter={()=>setActive(entry[0])} onFocus={()=>setActive(entry[0])}>
        <Image src={entry[1]} width={48} height={48} loading="lazy" alt=""/>
        <span>{entry[0]}</span>
      </button>)}</div>}
    {(term||items.length>0)&&<div className="categoryProducts" key={term||active}>
      {!term&&<strong>{active}</strong>}
      {matches.map(item=><a key={item.id} href={'/product/'+encodeURIComponent(item.slug)}>
        <Image src={'/'+item.photo} width={120} height={120} alt=""/>
        <span>{item.name}<b><ProductPrice item={item}/></b></span>
      </a>)}
      {!matches.length&&<p role="status">No products found</p>}
    </div>}
    </div>
  </div>
}

export function CategoryMenu({entries,items,select}){
  const [open,setOpen]=useState(false)
  const root=useRef(null),trigger=useRef(null)
  useEffect(()=>{
    if(!open)return
    function outside(e){if(!root.current?.contains(e.target))setOpen(false)}
    function escape(e){
      if(e.key!=='Escape')return
      if(root.current?.contains(document.activeElement))trigger.current.focus()
      setOpen(false)
    }
    document.addEventListener('pointerdown',outside)
    document.addEventListener('keydown',escape)
    return ()=>{
      document.removeEventListener('pointerdown',outside)
      document.removeEventListener('keydown',escape)
    }
  },[open])
  function enter(){
    setOpen(true)
    requestAnimationFrame(()=>root.current?.querySelector('input')?.focus())
  }
  return <div className="categoryMenu" ref={root}
    onPointerEnter={e=>{if(e.pointerType==='mouse'&&matchMedia('(hover:hover)').matches)setOpen(true)}}
    onPointerLeave={()=>{if(!root.current.contains(document.activeElement))setOpen(false)}}
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false)}}>
    <button ref={trigger} aria-expanded={open} aria-controls={open?'categoryPopup':undefined}
      onClick={enter} onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();enter()}}}>Categories</button>
    {open&&<div id="categoryPopup">
      <CategoryList entries={entries} items={items} select={entry=>{setOpen(false);trigger.current.focus();select(entry)}}/>
    </div>}
  </div>
}
