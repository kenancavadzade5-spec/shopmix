'use client'
import {useState,useEffect,useRef} from 'react'
import {Favorites,useWishlist} from './wishlist-ui'
import Image from 'next/image'
const cats=["Electronics","Fashion","Home & Kitchen","Beauty","Kids","Accessories"]
const images=["036613ce6d4bc58a.png","7e6e989d3caf3475.png","003e566d8cc48d50.png","28746e973bc2ef3f.png","7e14fdfbd3937788.png","7a697fe64a1201c4.png","7f08ab235f82cd9c.png"]
const money=n=>(n/100).toFixed(2).replace('.',',')+' AZN'
function photo(file,alt='',priority=false){return <Image src={'/'+file} alt={alt} width={680} height={480} priority={priority}/>}
export default function Shop({items,p,wishlist=false}){
 const [bag,B]=useState({}),[qty,Q]=useState(1),[query,S]=useState(''),[open,O]=useState(false),[panel,P]=useState(''),[filter,F]=useState('')
 const dialog=useRef(null)
 useEffect(()=>{try{B(JSON.parse(localStorage.cart||'{}'))}catch{}},[])
 function cart(id,n){const b={...bag,[id]:Math.max(0,Math.min(99,n))};B(b);try{localStorage.cart=JSON.stringify(b)}catch{}}
 const {ids,mode,heart,error}=useWishlist()
 function show(title){P(title);O(false);dialog.current.showModal()}
 function search(s){S(s);F(s||'All products');show('Search results')}
 const matches=s=>items.filter(x=>(x.name+' '+x.category+(x.id===1?' headphones wireless noise cancelling':'')).toLowerCase().includes(s.toLowerCase().trim())||s==='All products')
 const saved=ids.map(id=>items.find(x=>x.id===id)).filter(Boolean),basket=items.filter(x=>bag[x.id])
 const count=basket.reduce((n,x)=>n+bag[x.id],0)
 function add(x,n=1){cart(x.id,(bag[x.id]||0)+n);show('Cart')}
 function cards(title,list,id){return <section id={id}><h2>{title}</h2><div className="grid">{list.map(x=><article key={x.id}>{heart(x)}<a href={'/product/'+x.slug}>{photo(x.photo,x.name)}{x.name}</a><small>★★★★★ 4.8</small><strong>{money(x.cents)}</strong><button onClick={()=>add(x)}>Add to cart</button></article>)}</div></section>}
 const categories=<div className="cats">{cats.map((c,i)=><button key={c} onClick={()=>search(c)}>{photo(images[i+1])}{c}</button>)}</div>
 const [signedIn,setSignedIn]=useState(false)
 useEffect(()=>{
 const params=new URLSearchParams(location.search)
 if(params.get('open')==='Wishlist')location.replace('/wishlist')
 else if(params.get('open')==='Cart')show('Cart')
 else if(params.get('q'))search(params.get('q').slice(0,100))
 const check=()=>fetch('/auth/session',{cache:'no-store'}).then(r=>r.json()).then(data=>setSignedIn(!!data.signedIn)).catch(()=>{})
 check()
 window.addEventListener('pageshow',check)
 return ()=>window.removeEventListener('pageshow',check)
 },[])
 const account=<button onClick={()=>location.assign(signedIn?'/profile':'/login')}>{signedIn?'My account':'Sign in'}</button>
 const wish=<a href="/wishlist" className="wishLink" aria-label="Wishlist">♥ <span>Wishlist ({saved.length})</span></a>
 const cartButton=<button onClick={()=>show('Cart')}>Cart ({count})</button>
 return <><aside>Big savings at ShopMix!　•　Fast delivery</aside><main>
 <header className={wishlist?'wishHeader':''}><a className="logo" href="/">ShopMix.com</a>
 <form onSubmit={e=>{e.preventDefault();search(query)}} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))O(false)}} onKeyDown={e=>{if(e.key==='Escape')O(false)}}>
 <input aria-label="Search products" type="search" placeholder="Search products, categories or brands..." value={query} onFocus={()=>O(true)} onChange={e=>{S(e.target.value);O(true)}}/>
 {open&&<div className="results"><b>Suggestions</b>{['headphones wireless','headphones noise cancelling','Sony'].map(t=><button type="button" className="plain" key={t} onClick={()=>search(t)}>⌕ {t}</button>)}<b>Matching products</b>{matches(query).slice(0,3).map(x=><a key={x.id} href={'/product/'+x.slug}>{photo(x.photo)}{x.name} · {money(x.cents)}</a>)}<button>View all search results →</button></div>}</form>
 {wishlist?<>{wish}{cartButton}{account}</>:<>{account}{wish}{cartButton}</>}</header>
 <nav><button onClick={()=>show('Categories')}>All categories</button><a href="/">Home</a><a href="/#deals">Deals</a><a href="/#featured">New arrivals</a><a href="/#best">Best sellers</a><button className="plain" onClick={()=>show('Brands')}>Brands</button><a href="#about">About us</a></nav>
 {error&&<div className="wishError" role="alert">{error} <button onClick={()=>location.reload()}>Retry</button></div>}
 {wishlist?<Favorites saved={saved} mode={mode} heart={heart} add={add}/>:p?<><div><a href="/">Home</a> / {p.category} / {p.id===1?'Headphones':p.name}</div>
 <div className="overview"><div className="gallery">{photo(p.photo,p.name,true)}<div>{photo(p.photo)} Product image · 1 of 1</div></div>
 <section><b>{p.id===1?'SONY • In stock':p.category}</b><h1>{p.name}{p.id===1?' Wireless Headphones':''}</h1>
 <small>★★★★☆ 4.8 {p.id===1?'· 327 reviews':''}</small><h2>{money(p.cents)}</h2>
 {p.id===1&&<><div><s>229.00 AZN</s> · Save 30%</div><p>Color: Black</p></>}
 <div><button onClick={()=>Q(Math.max(1,qty-1))}>−</button>　{qty}　<button onClick={()=>Q(Math.min(99,qty+1))}>+</button> {heart(p,true)}</div>
 <button onClick={()=>add(p,qty)}>Add to cart</button><button className="dark" onClick={()=>{cart(p.id,qty);show('Cart')}}>Buy now</button>Secure checkout • Delivery calculated at checkout</section></div>
 <div className="spec"><section><h2>Product description</h2>{p.id===1?'Enjoy wireless listening with active noise cancellation, a lightweight design and comfortable over-ear cushions.':p.name+' · '+p.category}</section><section><h2>Specifications</h2>{p.id===1?<>Brand: Sony<br/>Model: WH-CH720N<br/>Connectivity: Bluetooth<br/>Color: Black</>:p.category}</section></div>
 {cards('You may also like',[5,6,2,3,1].map(id=>items.find(x=>x.id===id)).filter(x=>x&&x.id!==p.id).slice(0,4),'related')}</>:<>
 <div className="hero"><div><h1>Your favorite products<br/><b>now for less!</b></h1><p>Big savings　•　Fast delivery</p><a className="btn" href="#featured">Shop now →</a></div>{photo(images[0],'ShopMix collection',true)}</div>
 <section><h2>Categories</h2>{categories}</section>
 {cards('Featured products',items.slice(0,5),'featured')}
 <div id="deals">{['Up to 30% off home essentials','Discover the new fashion collection'].map((t,i)=><div key={t}><section><h2>{t}</h2><button onClick={()=>search(cats[2-i])}>Explore deals →</button></section>{photo(images[3-i])}</div>)}</div>
 {cards('Best sellers',items.slice(5),'best')}
 <div className="trust">{['Secure payment','Fast delivery','Easy returns','Customer support'].map(t=><b key={t}>{t}</b>)}</div>
 <div className="news"><h2>Be the first to hear about deals!</h2><button onClick={()=>show('Subscribe')}>Subscribe</button></div></>}
 {wishlist?<footer id="about">© ShopMix.com</footer>:<footer id="about"><div><a className="logo" href="/">ShopMix.com</a><p>Your favorite products, all in one place.</p></div><div>Information<p>About us</p>Delivery & payment<p><button className="plain" onClick={()=>show('Privacy policy')}>Privacy policy</button></p></div><div>Categories{cats.slice(0,3).map(c=><p key={c}><button className="plain" onClick={()=>search(c)}>{c}</button></p>)}</div><div>Payment<p>Visa / Mastercard</p>Secure payment</div></footer>}
 <div className="mobile"><a href="/">Home</a><button onClick={()=>show('Categories')}>Categories</button>{wishlist?wish:cartButton}{account}</div>
 </main><dialog ref={dialog}><button style={{float:'right'}} onClick={()=>dialog.current.close()} aria-label="Close">×</button><h2>{panel}</h2>
 {panel==='Categories'?categories:panel==='Brands'?['Sony','Apple','Nike','Amazon','Philips','Xiaomi','Zara','De’Longhi','The Ordinary'].map(t=><button key={t} onClick={()=>search(t)}>{t}</button>):panel==='Privacy policy'?'Cart and guest favorites are saved in this browser. Signed-in favorites are stored in your account.':panel==='Account'?'Google sign-in is currently unavailable.':panel==='Subscribe'?'Newsletter subscriptions are currently unavailable.':<>
 {(panel==='Cart'?basket:matches(filter)).map(x=><div className="row" key={x.id}>{photo(x.photo)}<a href={'/product/'+x.slug}>{x.name}<br/>{money(x.cents)}</a>{panel==='Cart'?<><button onClick={()=>cart(x.id,bag[x.id]-1)}>−</button>{bag[x.id]}<button onClick={()=>cart(x.id,bag[x.id]+1)}>+</button></>:heart(x)}</div>)}
 {panel==='Cart'?<><h3>Total {money(basket.reduce((n,x)=>n+x.cents*bag[x.id],0))}</h3>Checkout is currently unavailable.</>:!matches(filter).length&&'No products found.'}</>}
 </dialog></>
}
