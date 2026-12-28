'use client'
import {usePathname} from 'next/navigation'
import {useRef} from 'react'
import Image from 'next/image'
import {ArrowRight,ArrowUpRight,ChevronDown,Heart,House,LayoutGrid,Library,LockKeyhole,Mail,MapPin,Package,RotateCcw,Search,ShoppingBag,Truck,UserRound,X} from 'lucide-react'

export function Wordmark(){
  return <a className="brand" href="/" aria-label="ShopMix home">
    <span aria-hidden="true"><i/><i/><i/></span>ShopMix
  </a>
}

export function StoreHeader({account='/profile',count,saved,search,categories}){
  const path=usePathname()
  const browse=useRef(null)
  return <>
    <header className="hub" id="top">
      <div className="hubLine">
        <Wordmark/>
        <button className="allKey" onClick={()=>browse.current.showModal()}><LayoutGrid/> Browse <ChevronDown size={15}/></button>
        <div className="find">
          {search||<form action="/"><input type="search" aria-label="Search products" placeholder="Search ShopMix" name="q"/><button aria-label="Search"><Search/></button></form>}
        </div>
        <div className="actions">
          <a href={account}><UserRound/><span>{account==='/login'?'Sign in':'Account'}</span></a>
          <a aria-label="Wishlist" href="/wishlist"><Heart/>{saved>0&&<sup>{saved}</sup>}</a>
          <a aria-label="Cart" href="/cart"><ShoppingBag/><span>Bag</span>{count>0&&<sup>{count}</sup>}</a>
        </div>
      </div>
      <nav className="hubNav">
        <a href="/" aria-current={path==='/'?'page':undefined}>For you</a>
        {categories||<a href="/?categories=1">Categories</a>}
        <a href="/#picks">Editor’s picks</a>
        <a href="/#journal">Guides</a>
        <a href="/profile?orders=1"><Package/>Track an order</a>
        <a href="/shipping"><Truck/>Free US shipping</a>
      </nav>
    </header>
    <dialog className="drawer" ref={browse}>
      <div className="lineTitle"><Wordmark/><button className="round" aria-label="Close menu" onClick={()=>browse.current.close()}><X/></button></div>
      {[[LayoutGrid,'Explore departments','/?categories=1'],[Library,'Buying guides','/#journal'],[UserRound,'Account',account],[Heart,'Saved items','/wishlist'],[Package,'Orders','/profile?orders=1'],[Truck,'Delivery','/shipping'],[RotateCcw,'Returns','/refund']].map(([Icon,title,url])=>
        <a className="menuLine" href={url} onClick={()=>browse.current.close()} key={title}><Icon/>{title}<ArrowUpRight size={16}/></a>)}
    </dialog>
    <nav className="pocket" aria-label="Mobile">
      <a href="/" aria-current={path==='/'?'page':undefined}><House/>Home</a>
      <button onClick={()=>browse.current.showModal()}><LayoutGrid/>Browse</button>
      <a href="/cart" aria-current={path==='/cart'?'page':undefined}><ShoppingBag/>Bag {count>0&&'('+count+')'}</a>
      <a href="/profile?orders=1"><Package/>Orders</a>
      <a href={account} aria-current={path===account?'page':undefined}><UserRound/>Account</a>
    </nav>
  </>
}

export function StoreFooter(){
  return <footer className="finish">
    <div className="supportRow">
      {[[Truck,'Delivery','Free shipping in the US','/shipping'],[RotateCcw,'Returns','Read the return policy','/refund'],[Package,'Order history','Review your orders','/profile?orders=1'],[Mail,'Contact us','Email ShopMix','mailto:orders@getshopmix.com']].map(([Icon,h,p,url])=>
        <a key={h} href={url}><Icon/><span><b>{h}</b><small>{p}</small></span><ArrowUpRight/></a>)}
    </div>
    <div className="footGrid">
      <div><Wordmark/><p>Useful finds for home, work and play.</p></div>
      <div><b>Explore</b><a href="/#departments">Departments</a><a href="/#picks">Editor’s picks</a><a href="/#journal">Guides</a></div>
      <div><b>Personal</b><a href="/profile">Your account</a><a href="/wishlist">Saved items</a><a href="/cart">Shopping bag</a></div>
      <div><b>Customer care</b><a href="/shipping">Shipping</a><a href="/refund">Refunds &amp; returns</a><a href="/login?info=1#help">Sign-in help</a></div>
    </div>
    <div className="copyright">© ShopMix.com <span><MapPin/> US / USD</span><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="#top">Top ↑</a></div>
  </footer>
}

export function Feature({image,tag,title,children}){
  const login=tag==='YOUR SHOPMIX'
  const paused=['PAYMENT','CHECKOUT'].includes(tag)
  const Icon=paused?LockKeyhole:tag==='SAVED'?Heart:tag==='YOUR BAG'?ShoppingBag:Search
  if(login)return <section className="access">
    <div className="accessWelcome"><Wordmark/><h2>One account.<br/>All your finds.</h2>
      <div><Heart/> Save your favorites</div><div><Package/> Follow your orders</div><div><MapPin/> Manage your addresses</div>
    </div>
    <div className="accessForm"><h1>{title}</h1>{children}</div>
  </section>
  return <div className="stateLayout">
    <section className="stateBox">
      <div className="stateMark">{tag.startsWith('404')?<Image src={'/'+image+'.png'} alt="" width={100} height={100}/>:<Icon/>}</div>
      <span className="eyebrow">{tag}</span><h1>{title}</h1>{children}
    </section>
    <section className="nextSteps">
      <h2>{paused?'Order help':'Explore ShopMix'}</h2>
      {(paused?[[Package,'My orders','/profile?orders=1'],[Truck,'Shipping information','/shipping'],[Mail,'Contact support','mailto:orders@getshopmix.com']]:
        [['frame','Creative tech'],['wave','Personal audio'],['ritual','Kitchen essentials']]).map(([Thumb,label,url],k)=>
        <a key={label} href={url||'/?story='+[6,2,1][k]}>{url?<Thumb/>:<Image src={'/editorial/'+Thumb+'.png'} width={124} height={88} alt=""/>}{label}<ArrowRight/></a>)}
    </section>
  </div>
}
