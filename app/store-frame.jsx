'use client'

import {useState,useRef} from 'react'
import {usePathname} from 'next/navigation'
import Image from 'next/image'
import {Asterisk,ArrowUpRight,ArrowUp,Heart,ShoppingBag,UserRound,Search,House,LayoutGrid,Truck,Menu,X} from 'lucide-react'
import PolicyLinks from './policy-links'

export function Wordmark(){
  return <a className="wordmark" href="/" aria-label="ShopMix home">shopmix<Asterisk strokeWidth={3.4} aria-hidden/></a>
}

export function StoreHeader({account='/profile',count,saved,search,categories}) {
  const path=usePathname()
  const menu=useRef(null)
  const [active,setActive]=useState(false)
  const links=<><a href="/#featured">Discover</a>{categories||<a href="/?categories=1">Categories</a>}<a href="/#journal">The journal</a></>
  return <>
    <div className="dispatch" id="top"><a href="/shipping"><Truck size={15}/> Free US shipping <span>/</span> Details <ArrowUpRight size={14}/></a></div>
    <header className="mast">
      <button className="menuKey" aria-label="Open navigation" onClick={()=>menu.current.showModal()}><Menu/></button>
      <Wordmark/>
      <nav>{links}</nav>
      <div className={'finder'+(active?' expanded':'')}>
        <Search size={20}/>
        {search||<form action="/"><input name="q" type="search" aria-label="Search products" placeholder="Search ShopMix"/></form>}
      </div>
      <div className="tools">
        <button className="searchKey" aria-expanded={active} aria-label="Search" onClick={()=>{setActive(!active);if(!active)requestAnimationFrame(()=>document.querySelector('.finder input')?.focus())}}>{active?<X/>:<Search/>}</button>
        <a className="userLink" href={account} aria-label={account==='/login'?'Sign in':'My account'}><UserRound/></a>
        <a className="heartLink" href="/wishlist" aria-label="Wishlist"><Heart/>{saved>0&&<sup>{saved}</sup>}</a>
        <a href="/cart" aria-label="Cart"><ShoppingBag/>{count>0&&<sup>{count}</sup>}</a>
      </div>
    </header>
    <dialog ref={menu} className="mixDrawer">
      <button className="roundKey" aria-label="Close navigation" onClick={()=>menu.current.close()}><X/></button>
      <Wordmark/>
      <div onClick={()=>menu.current.close()}>{links}<a href="/profile?orders=1">Orders</a><a href="/shipping">Shipping</a><a href="/refund">Returns</a></div>
    </dialog>
    <div className="dock" role="navigation" aria-label="Mobile">
      {[[House,'Home','/'],[LayoutGrid,'Explore','/?categories=1'],[Heart,'Saved','/wishlist'],[ShoppingBag,'Bag','/cart'],[UserRound,'Account',account]].map(([Glyph,label,url])=>
        <a href={url} key={label} aria-current={path===url?'page':undefined}><Glyph/>{label}</a>)}
    </div>
  </>
}

export function StoreFooter(){
  return <footer className="colophon" id="about">
    <div className="footColumns">
      <div><Wordmark/><p>Objects for life in motion.</p></div>
      <div><b>Discover</b><a href="/#featured">Collections</a><a href="/#journal">The journal</a><a href="/wishlist">Saved items</a></div>
      <div><b>Customer care</b><a href="/profile?orders=1">Track an order</a><a href="/profile">My account</a><a href="mailto:orders@getshopmix.com">Contact us <ArrowUpRight size={15}/></a></div>
      <a className="toTop" href="#top" aria-label="Back to top"><ArrowUp/></a>
    </div>
    <div className="footBase"><span>© ShopMix.com</span><PolicyLinks/></div>
  </footer>
}

export function Feature({image,tag,title,children}){
  const art=tag==='YOUR SHOPMIX'?'wave':tag==='CHECKOUT'?'ritual':tag==='YOUR BAG'?'pace':null
  return <section className="cover">
    <div className="coverArt">
      <Image src={art?'/editorial/'+art+'.png':'/'+image+'.png'} width={900} height={880} sizes="(max-width:820px) 100vw, 48vw" alt="" preload/>
      <span>ShopMix　/　US</span>
    </div>
    <div className="coverCopy">
      <div className="kicker">{tag}</div>
      <h1>{title}</h1>{children}
    </div>
  </section>
}
