'use client'
import {useState,useEffect,useRef} from 'react'
import {Favorites,useWishlist} from './wishlist-ui'
import {ShoppingCart,useCart} from './cart-ui'
import Image from 'next/image'
import {StoreHeader,StoreFooter} from './store-frame'
import {Campaign,PreviewDepartments,Journal,StoryDialog} from './campaign'
import ProductTile from './product-tile'
import {ArrowUpRight,ArrowRight,Minus,Plus,X} from 'lucide-react'
import ProductPrice from './product-price'
const imageSizes={
 product:'(max-width: 820px) 90vw, 52vw',
 category:'(max-width: 820px) 42vw, 24vw',
 thumb:'64px'
}
function photo(file,alt='',slot='thumb'){
 const main=slot==='product'
 return <Image src={'/'+file} alt={alt} width={680} height={480} sizes={imageSizes[slot]}
   preload={main} fetchPriority={main?'high':'auto'} loading={main?undefined:'lazy'}/>
}
export default function Shop({items,p,wishlist=false,cartPage=false}){
 const [qty,Q]=useState(1),[query,S]=useState(''),[open,O]=useState(false),[panel,P]=useState(''),[filter,F]=useState('')
 const dialog=useRef(null)
 const [story,read]=useState(null)
 const [limit,more]=useState(8)
 function openStory(i){dialog.current.close();read(i)}
 const [order,setOrder]=useState('all')
 const {ids,mode,heart,error}=useWishlist()
 function show(title){P(title);O(false);dialog.current.showModal()}
 function search(s){setOrder('all');S(s);F(s||'All products');show('Search results')}
 const matches=s=>items.filter(x=>(x.name+' '+x.category).toLowerCase().includes(s.toLowerCase().trim())||s==='All products')
 const results=panel==='Search results'?matches(filter):[]
 if(order==='price')results.sort((a,b)=>a.currency===b.currency?a.cents-b.cents:a.currency==='USD'?-1:1)
 if(order==='latest')results.sort((a,b)=>b.id-a.id)
 const saved=ids.map(id=>items.find(x=>x.id===id)).filter(Boolean)
 const basket=useCart(items,cartPage)
 const {count,add,busy}=basket
 function cards(title,list,id){
   return list.length>0&&<section id={id}>
     <div className="sectionTitle"><h2>{title}</h2>{id==='featured'&&<button onClick={()=>search('')}>View all <ArrowUpRight size={16}/></button>}</div>
     <div className="tiles">{list.map(x=><ProductTile key={x.id} item={x} {...{heart,add,busy}}/>)}</div>
   </section>
 }
 const cats=[...new Set(items.map(x=>x.category))]
 const categories=cats.length?<div className="departments">{cats.map(c=>
   <button key={c} onClick={()=>search(c)}>{photo(items.find(x=>x.category===c).photo,'','category')}<span>{c}<ArrowUpRight size={18}/></span></button>
 )}</div>:<PreviewDepartments onRead={openStory}/>
 const [sessionFallback,setSessionFallback]=useState(false)
 const signedIn=mode==='account'||(mode==='failed'&&sessionFallback)
 useEffect(()=>{
 const params=new URLSearchParams(location.search)
 if(params.get('open')==='Wishlist')location.replace('/wishlist')
 else if(params.get('open')==='Cart')location.replace('/cart')
 else if(params.has('categories'))show('Categories')
 else if(params.get('q'))search(params.get('q').slice(0,100))
 },[])
 useEffect(()=>{
   if(mode!=='failed') return
   const controller=new AbortController()
   fetch('/auth/session',{cache:'no-store',signal:controller.signal})
     .then(r=>r.json()).then(data=>setSessionFallback(!!data.signedIn)).catch(()=>{})
   return ()=>controller.abort()
 },[mode])
 const searchForm=<form onSubmit={e=>{e.preventDefault();search(query)}} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))O(false)}} onKeyDown={e=>{if(e.key==='Escape')O(false)}}>
 <input aria-label="Search products" type="search" placeholder="Search ShopMix" value={query} onFocus={()=>O(true)} onChange={e=>{S(e.target.value);O(true)}}/>
 {open&&<div className="results"><b>{items.length?'Matching products':'Collection preview'}</b>{matches(query).slice(0,3).map(x=><a key={x.id} href={'/product/'+encodeURIComponent(x.slug)}>{photo(x.photo)}{x.name} · <ProductPrice item={x}/></a>)}{items.length?<button>View all search results →</button>:<button type="button" onClick={()=>show('Categories')}>Explore the journal →</button>}</div>}</form>
 return <>
 <StoreHeader account={signedIn?'/profile':'/login'} search={searchForm} count={count} saved={saved.length}
   categories={<button onClick={()=>show('Categories')}>Categories</button>}/>
 <main className={'storeMain'+(!cartPage&&!wishlist&&!p?' front':'')}>
 {error&&<div className="wishError" role="alert">{error} <button onClick={()=>location.reload()}>Retry</button></div>}
 {!cartPage&&basket.error&&<div role="alert" className="wishError">{basket.error} <a href="/cart">View cart</a></div>}
 {cartPage?<ShoppingCart state={basket}/>:wishlist?<Favorites saved={saved} mode={mode} heart={heart} add={add} busy={busy}/>:p?<><div className="trail"><a href="/">Home</a> / {p.category} / {p.name}</div>
 <div className="overview"><div className="gallery">{photo(p.photo,p.name,'product')}</div>
 <section className="productCopy">
   <div className="kicker">{p.category}</div>
   <h1>{p.name}</h1>
   <h2><ProductPrice item={p}/></h2>
   {p.description&&<p>{p.description}</p>}
   <div className="purchaseRow">
     <div className="stepper">
       <button aria-label="Decrease quantity" onClick={()=>Q(Math.max(1,qty-1))}><Minus size={16}/></button>
       {qty}
       <button aria-label="Increase quantity" onClick={()=>Q(Math.min(99,qty+1))}><Plus size={16}/></button>
     </div>
     {heart(p,true)}
   </div>
   <button className="addBag" disabled={busy||p.currency!=='USD'||p.in_stock===false} onClick={()=>add(p,qty)}>
     {p.in_stock===false?'Out of stock':p.currency==='USD'?'Add to bag':'USD price pending'}<ArrowRight/>
   </button>
   <p>Checkout is paused.</p>
   <details><summary>Delivery &amp; returns</summary><a href="/shipping">US shipping</a>　<a href="/refund">Refunds &amp; returns</a></details>
 </section></div>
 {cards('You may also like',items.filter(x=>x.id!==p.id).slice(0,4),'related')}</>:<>
   <Campaign onRead={openStory}/>
   <section id="departments">
     <div className="sectionTitle"><h2>Explore by <em>category</em></h2>
       <button onClick={()=>show('Categories')}>View all <ArrowUpRight size={16}/></button>
     </div>
     {categories}
   </section>
   {items.length?<>
     {cards('The selection',items.slice(0,limit),'featured')}
     {items.length>limit&&<button className="moreItems" onClick={()=>more(n=>n+8)}>Show more</button>}
   </>:<section className="opening" id="featured">
     <div><span className="kicker">Collection preview</span><h2>Our next collection is on its way.</h2>
     <p>Explore the stories behind the edit while we check stock and delivery. Orders are paused.</p></div>
     <a href="/profile?orders=1">Track an order <ArrowRight size={20}/></a>
   </section>}
   <Journal onRead={openStory}/>
 </>}
 </main>
 <StoreFooter/>
 {story!==null&&<StoryDialog story={story} close={()=>read(null)}/>}
 <dialog className="storeDialog" ref={dialog} onClose={()=>P('')}><button className="closePanel" onClick={()=>dialog.current.close()} aria-label="Close"><X/></button><h2>{panel}</h2>
 {!panel?null:panel==='Categories'?categories:<>
 {results.length>0&&<>
 <div className="sortRow">{['all','latest','price'].map((key,n)=><button key={key} aria-pressed={order===key} onClick={()=>setOrder(key)}>{['All','Latest','Price ↑'][n]}</button>)}
 <button onClick={()=>show('Categories')}>Filter +</button></div>
 {cards(filter,results,'matches')}
 </>}
 {!results.length&&<section><h2>No matches yet.</h2><p>{items.length?'Try a shorter phrase or browse by category.':'The collection is in preview. Browse our editorial picks while orders are paused.'}</p><button onClick={()=>show('Categories')}>Categories</button></section>}</>}
 </dialog></>
}
