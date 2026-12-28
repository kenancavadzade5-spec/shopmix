'use client'
import {useState,useEffect,useRef} from 'react'
import {Favorites,useWishlist} from './wishlist-ui'
import {ShoppingCart,useCart} from './cart-ui'
import Image from 'next/image'
import {Feature,StoreHeader,StoreFooter} from './store-frame'
const edits=[
 ['THE EVERYDAY EDIT','Good things,','every day.','036613ce6d4bc58a.png'],
 ['THE STYLE EDIT','Step into','the light.','fbecd737cf7a8d96.png'],
 ['THE KITCHEN EDIT','Slow starts,','bold coffee.','b21959f78b116162.png']
]
function Banner(){
 const [index,select]=useState(0)
 const [label,first,last,image]=edits[index]
 return <section className={'edit slide'+index} aria-label="Collections">
   <div key={index} aria-live="polite">
     <b>{label}　/　0{index+1}</b>
     <h1>{first}<br/>{last}</h1>
     <a href="#featured" className="btn">Shop the edit　↗</a>
   </div>
   {photo(image,label,'hero')}
   <button aria-label="Next banner" onClick={()=>select((index+1)%edits.length)}>0{index+1}　/　03</button>
 </section>
}
import ProductPrice from './product-price'
const imageSizes={
 hero:'(max-width: 820px) calc(100vw - 64px), (max-width: 1440px) calc(50vw - 60px), 756px',
 product:'(max-width: 820px) calc(100vw - 32px), (max-width: 1440px) calc(50vw - 55px), 656px',
 card:'(max-width: 820px) calc(50vw - 41px), (max-width: 1120px) 29vw, (max-width: 1440px) 22vw, 294px',
 related:'(max-width: 820px) calc(50vw - 41px), (max-width: 1440px) 22vw, 298px',
 category:'(max-width: 820px) 64px, 100px',
 deal:'(max-width: 820px) 31vw, (max-width: 1440px) 15vw, 206px',
 thumb:'64px'
}
function photo(file,alt='',slot='thumb'){
 const main=slot==='hero'||slot==='product'
 return <Image src={'/'+file} alt={alt} width={680} height={480} sizes={imageSizes[slot]}
   preload={main} fetchPriority={main?'high':'auto'} loading={main?undefined:'lazy'}/>
}
export default function Shop({items,p,wishlist=false,cartPage=false}){
 const [qty,Q]=useState(1),[query,S]=useState(''),[open,O]=useState(false),[panel,P]=useState(''),[filter,F]=useState('')
 const dialog=useRef(null)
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
 function cards(title,list,id){return list.length>0 && <section id={id}><h2>{title}</h2><div className="grid">{list.map(x=><article key={x.id}>{heart(x)}<a href={'/product/'+encodeURIComponent(x.slug)}>{photo(x.photo,x.name,id==='related'?'related':'card')}{x.name}</a><strong><ProductPrice item={x}/></strong><button className="quickAdd" aria-label={'Add '+x.name+' to cart'} disabled={busy||x.currency!=='USD'} onClick={()=>add(x)}>{x.currency==='USD'?'+':'—'}</button></article>)}</div></section>}
 const cats=[...new Set(items.map(x=>x.category))]
 const categories=<div className="catalogCategories">{cats.map(c=><button key={c} onClick={()=>search(c)}>{photo(items.find(x=>x.category===c).photo,'','category')}{c}</button>)}</div>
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
 <input aria-label="Search products" type="search" placeholder="Find your everyday essentials" value={query} onFocus={()=>O(true)} onChange={e=>{S(e.target.value);O(true)}}/>
 {open&&<div className="results"><b>Matching products</b>{matches(query).slice(0,3).map(x=><a key={x.id} href={'/product/'+encodeURIComponent(x.slug)}>{photo(x.photo)}{x.name} · <ProductPrice item={x}/></a>)}<button>View all search results →</button></div>}</form>
 return <>
 <StoreHeader account={signedIn?'/profile':'/login'} search={searchForm} count={count} saved={saved.length}
   categories={<button onClick={()=>show('Categories')}>Categories</button>}/>
 <main className="storeMain">
 {error&&<div className="wishError" role="alert">{error} <button onClick={()=>location.reload()}>Retry</button></div>}
 {!cartPage&&basket.error&&<div role="alert" className="wishError">{basket.error} <a href="/cart">View cart</a></div>}
 {cartPage?<ShoppingCart state={basket}/>:wishlist?<Favorites saved={saved} mode={mode} heart={heart} add={add} busy={busy}/>:p?<><div><a href="/">Home</a> / {p.category} / {p.name}</div>
 <div className="overview"><div className="gallery">{photo(p.photo,p.name,'product')}</div>
 <section><b>{p.category}</b><h1>{p.name}</h1>
 <h2><ProductPrice item={p}/></h2>
 <div><button onClick={()=>Q(Math.max(1,qty-1))}>−</button>　{qty}　<button onClick={()=>Q(Math.min(99,qty+1))}>+</button> {heart(p,true)}</div>
 <button disabled={busy||p.currency!=='USD'} onClick={()=>add(p,qty)}>{p.currency==='USD'?'Add to cart':'USD price pending'}</button><p>Checkout is paused.</p></section></div>
 <div className="spec"><section><h2>Product description</h2>{p.description || p.name+' · '+p.category}</section><section><h2>Delivery &amp; returns</h2><a href="/shipping">US shipping</a> · <a href="/refund">Refunds &amp; returns</a></section></div>
 {cards('You may also like',items.filter(x=>x.id!==p.id).slice(0,4),'related')}</>:!items.length?<Feature image="036613ce6d4bc58a" tag="NEXT COLLECTION" title="Worth the wait.">
   <p>We’re checking the details of our next collection. You can still review earlier orders.</p>
   <a className="btn" href="/profile?orders=1">My orders</a>
   <a href="/shipping">Shipping information　↗</a>
 </Feature>:<>
 <Banner/>
 <section><div className="sectionHeading"><h2>Explore by category</h2><button onClick={()=>show('Categories')}>View all ↗</button></div>{categories}</section>
 {cards('In the spotlight',items.slice(0,4),'featured')}
 {cards('More products',items.slice(4),'best')}
 {matches('audio').length>0&&<div className="audioEdit"><div><h2>Sound, refined.</h2><button onClick={()=>search('audio')}>Shop audio</button></div>{photo('00773715a7a2c17e.png','Smart speaker','deal')}</div>}
 </>}
 <StoreFooter/>
 </main><dialog className="storeDialog" ref={dialog} onClose={()=>P('')}><button className="closePanel" onClick={()=>dialog.current.close()} aria-label="Close">×</button><h2>{panel}</h2>
 {!panel?null:panel==='Categories'?(cats.length?categories:<p>Our next collection is on the way.</p>):<>
 {results.length>0&&<>
 <div className="sortRow">{['all','latest','price'].map((key,n)=><button key={key} aria-pressed={order===key} onClick={()=>setOrder(key)}>{['All','Latest','Price ↑'][n]}</button>)}
 <button onClick={()=>show('Categories')}>Filter +</button></div>
 {cards(filter,results,'matches')}
 </>}
 {!results.length&&<section><h2>No matches yet.</h2><p>Try a shorter phrase or browse by category.</p><button onClick={()=>show('Categories')}>Categories</button></section>}</>}
 </dialog></>
}
