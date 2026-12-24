'use client'
import {useState,useEffect,useRef} from 'react'
import {Favorites,useWishlist} from './wishlist-ui'
import {ShoppingCart,useCart} from './cart-ui'
import Image from 'next/image'
const cats=["Electronics","Fashion","Home & Kitchen","Beauty","Kids","Accessories"]
const images=["036613ce6d4bc58a.png","7e6e989d3caf3475.png","003e566d8cc48d50.png","28746e973bc2ef3f.png","7e14fdfbd3937788.png","7a697fe64a1201c4.png","7f08ab235f82cd9c.png"]
import ProductPrice from './product-price'
const imageSizes={
 hero:'(max-width: 820px) calc(100vw - 64px), (max-width: 1440px) calc(50vw - 60px), 648px',
 product:'(max-width: 820px) calc(100vw - 32px), (max-width: 1440px) calc(50vw - 55px), 656px',
 card:'(max-width: 820px) calc(50vw - 41px), (max-width: 1120px) 29vw, (max-width: 1440px) 17vw, 230px',
 related:'(max-width: 820px) calc(50vw - 41px), (max-width: 1440px) 22vw, 298px',
 category:'(max-width: 820px) 64px, 100px',
 deal:'(max-width: 820px) 31vw, (max-width: 1440px) 15vw, 206px',
 thumb:'64px'
}
function photo(file,alt='',slot='thumb'){
 const main=slot==='hero'||slot==='product'
 return <Image src={'/'+file} alt={alt} width={680} height={480} sizes={imageSizes[slot]}
   preload={main} fetchPriority={main?'high':slot==='category'?'auto':'low'} loading={main?undefined:'lazy'}/>
}
export default function Shop({items,p,wishlist=false,cartPage=false}){
 const [qty,Q]=useState(1),[query,S]=useState(''),[open,O]=useState(false),[panel,P]=useState(''),[filter,F]=useState('')
 const dialog=useRef(null)
 const {ids,mode,heart,error}=useWishlist()
 function show(title){P(title);O(false);dialog.current.showModal()}
 function search(s){S(s);F(s||'All products');show('Search results')}
 const matches=s=>items.filter(x=>(x.name+' '+x.category+(x.id===1?' headphones wireless noise cancelling':'')).toLowerCase().includes(s.toLowerCase().trim())||s==='All products')
 const results=panel==='Search results'?matches(filter):[]
 const saved=ids.map(id=>items.find(x=>x.id===id)).filter(Boolean)
 const basket=useCart(items,cartPage)
 const {count,add,busy}=basket
 function cards(title,list,id){return <section id={id}><h2>{title}</h2><div className="grid">{list.map(x=><article key={x.id}>{heart(x)}<a href={'/product/'+x.slug}>{photo(x.photo,x.name,id==='related'?'related':'card')}{x.name}</a><small>★★★★★ 4.8</small><strong><ProductPrice item={x}/></strong><button disabled={busy||x.currency!=='USD'} onClick={()=>add(x)}>{x.currency==='USD'?'Add to cart':'USD price pending'}</button></article>)}</div></section>}
 const categories=<div className="cats">{cats.map((c,i)=><button key={c} onClick={()=>search(c)}>{photo(images[i+1],'','category')}{c}</button>)}</div>
 const [sessionFallback,setSessionFallback]=useState(false)
 const signedIn=mode==='account'||(mode==='failed'&&sessionFallback)
 useEffect(()=>{
 const params=new URLSearchParams(location.search)
 if(params.get('open')==='Wishlist')location.replace('/wishlist')
 else if(params.get('open')==='Cart')location.replace('/cart')
 else if(params.get('q'))search(params.get('q').slice(0,100))
 },[])
 useEffect(()=>{
   if(mode!=='failed') return
   const controller=new AbortController()
   fetch('/auth/session',{cache:'no-store',signal:controller.signal})
     .then(r=>r.json()).then(data=>setSessionFallback(!!data.signedIn)).catch(()=>{})
   return ()=>controller.abort()
 },[mode])
 const account=<button onClick={()=>location.assign(signedIn?'/profile':'/login')}>{signedIn?'My account':'Sign in'}</button>
 const wish=<a href="/wishlist" className="wishLink" aria-label="Wishlist">♥ <span>Wishlist ({saved.length})</span></a>
 const cartButton=<button onClick={()=>location.assign('/cart')}>Cart ({count})</button>
 return <><aside>Big savings at ShopMix!　•　Free US shipping</aside><main>
 <header className={wishlist||cartPage?'wishHeader':''}><a className="logo" href="/">ShopMix.com</a>
 <form onSubmit={e=>{e.preventDefault();search(query)}} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))O(false)}} onKeyDown={e=>{if(e.key==='Escape')O(false)}}>
 <input aria-label="Search products" type="search" placeholder="Search products, categories or brands..." value={query} onFocus={()=>O(true)} onChange={e=>{S(e.target.value);O(true)}}/>
 {open&&<div className="results"><b>Suggestions</b>{['headphones wireless','headphones noise cancelling','Sony'].map(t=><button type="button" className="plain" key={t} onClick={()=>search(t)}>⌕ {t}</button>)}<b>Matching products</b>{matches(query).slice(0,3).map(x=><a key={x.id} href={'/product/'+x.slug}>{photo(x.photo)}{x.name} · <ProductPrice item={x}/></a>)}<button>View all search results →</button></div>}</form>
 {wishlist||cartPage?<>{wish}{cartButton}{account}</>:<>{account}{wish}{cartButton}</>}</header>
 <nav><button onClick={()=>show('Categories')}>All categories</button><a href="/">Home</a><a href="/#deals">Deals</a><a href="/#featured">New arrivals</a><a href="/#best">Best sellers</a><button className="plain" onClick={()=>show('Brands')}>Brands</button><a href="#about">About us</a></nav>
 {error&&<div className="wishError" role="alert">{error} <button onClick={()=>location.reload()}>Retry</button></div>}
 {!cartPage&&basket.error&&<div role="alert" className="wishError">{basket.error} <a href="/cart">View cart</a></div>}
 {cartPage?<ShoppingCart state={basket}/>:wishlist?<Favorites saved={saved} mode={mode} heart={heart} add={add} busy={busy}/>:p?<><div><a href="/">Home</a> / {p.category} / {p.id===1?'Headphones':p.name}</div>
 <div className="overview"><div className="gallery">{photo(p.photo,p.name,'product')}<div>{photo(p.photo)} Product image · 1 of 1</div></div>
 <section><b>{p.id===1?'SONY • In stock':p.category}</b><h1>{p.name}{p.id===1?' Wireless Headphones':''}</h1>
 <small>★★★★☆ 4.8 {p.id===1?'· 327 reviews':''}</small><h2><ProductPrice item={p}/></h2>
 {p.id===2&&<p>White · EU 42</p>}
 {p.id===1&&<><p>Color: Black</p></>}
 <div><button onClick={()=>Q(Math.max(1,qty-1))}>−</button>　{qty}　<button onClick={()=>Q(Math.min(99,qty+1))}>+</button> {heart(p,true)}</div>
 <button disabled={busy||p.currency!=='USD'} onClick={()=>add(p,qty)}>{p.currency==='USD'?'Add to cart':'USD price pending'}</button><button className="dark" disabled={busy||p.currency!=='USD'} onClick={()=>add(p,qty,true)}>Buy now</button>Free US shipping</section></div>
 <div className="spec"><section><h2>Product description</h2>{p.id===1?'Enjoy wireless listening with active noise cancellation, a lightweight design and comfortable over-ear cushions.':p.name+' · '+p.category}</section><section><h2>Specifications</h2>{p.id===1?<>Brand: Sony<br/>Model: WH-CH720N<br/>Connectivity: Bluetooth<br/>Color: Black</>:p.category}</section></div>
 {cards('You may also like',[5,6,2,3,1].map(id=>items.find(x=>x.id===id)).filter(x=>x&&x.id!==p.id).slice(0,4),'related')}</>:<>
 <div className="hero"><div><h1>Your favorite products<br/><b>now for less!</b></h1><p>Big savings　•　Free US shipping</p><a className="btn" href="#featured">Shop now →</a></div>{photo(images[0],'ShopMix collection','hero')}</div>
 <section><h2>Categories</h2>{categories}</section>
 {cards('Featured products',items.slice(0,5),'featured')}
 <div id="deals">{['Up to 30% off home essentials','Discover the new fashion collection'].map((t,i)=><div key={t}><section><h2>{t}</h2><button onClick={()=>search(cats[2-i])}>Explore deals →</button></section>{photo(images[3-i],'','deal')}</div>)}</div>
 {cards('Best sellers',items.slice(5),'best')}
 <div className="trust">{['Secure payment','Free US shipping','Easy returns','Customer support'].map(t=><b key={t}>{t}</b>)}</div>
 <div className="news"><h2>Be the first to hear about deals!</h2><button onClick={()=>show('Subscribe')}>Subscribe</button></div></>}
 {wishlist||cartPage?<footer id="about">© ShopMix.com</footer>:<footer id="about"><div><a className="logo" href="/">ShopMix.com</a><p>Your favorite products, all in one place.</p></div><div>Information<p>About us</p>Delivery & payment<p><button className="plain" onClick={()=>show('Privacy policy')}>Privacy policy</button></p></div><div>Categories{cats.slice(0,3).map(c=><p key={c}><button className="plain" onClick={()=>search(c)}>{c}</button></p>)}</div><div>Payment<p>Visa / Mastercard</p>Secure payment</div></footer>}
 <div className="mobile"><a href="/">Home</a><button onClick={()=>show('Categories')}>Categories</button>{wishlist?wish:cartButton}{account}</div>
 </main><dialog ref={dialog} onClose={()=>P('')}><button style={{float:'right'}} onClick={()=>dialog.current.close()} aria-label="Close">×</button><h2>{panel}</h2>
 {!panel?null:panel==='Categories'?categories:panel==='Brands'?['Sony','Apple','Nike','Amazon','Philips','Xiaomi','Zara','De’Longhi','The Ordinary'].map(t=><button key={t} onClick={()=>search(t)}>{t}</button>):panel==='Privacy policy'?'Guest carts and favorites are saved in this browser. Signed-in carts, orders and favorites are stored in your account.':panel==='Account'?'Google sign-in is currently unavailable.':panel==='Subscribe'?'Newsletter subscriptions are currently unavailable.':<>
 {results.map(x=><div className="row" key={x.id}>{photo(x.photo)}<a href={'/product/'+x.slug}>{x.name}<br/><ProductPrice item={x}/></a>{heart(x)}</div>)}
 {!results.length&&'No products found.'}</>}
 </dialog></>
}
