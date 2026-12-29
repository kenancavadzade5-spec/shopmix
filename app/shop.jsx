'use client'
import {CategoryMenu,CategoryList} from './category-menu'
import {useState,useEffect,useRef,useMemo} from 'react'
import {Favorites,useWishlist} from './wishlist-ui'
import {ShoppingCart,useCart} from './cart-ui'
import Image from './store-image'
import {StoreHeader,StoreFooter} from './store-frame'
import {Campaign,NewYearPicks,PreviewDepartments,StoryDialog,departments} from './campaign'
import ProductTile,{itemLabel} from './product-tile'
import {ArrowUpRight,ArrowRight,Minus,Plus,X,Search,SlidersHorizontal,LayoutGrid,List,Truck,RotateCcw,ZoomIn} from 'lucide-react'
import ProductPrice from './product-price'
import Compare from './compare'
import {ShoppingTools,useCatalogReturn} from './shopping-tools'
import {related,matching,regularPrice,under,recentItems} from './discovery.mjs'
import SearchPreview from './search-preview'
import Community,{Summary,Specifications,useCommunity} from './community'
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
const PAGE_SIZE=4

export default function Shop({items:source,p,wishlist=false,cartPage=false}){
 const items=useMemo(()=>Array.from(new Map(source.map(item=>[item.id,item])).values())
   .map(item=>item.category?.split(' > ').includes('Kitchen, Dining & Bar')?{...item,category:'Kitchen'}:item),[source])
 const [focus,setFocus]=useState(0)
 const label=p&&itemLabel(p)
 const community=useCommunity(p?.id)
 const moreItems=p?related(items,items.find(x=>x.id===p.id)||p):[]
 const [qty,Q]=useState(1),[query,S]=useState(''),[open,O]=useState(false),[panel,P]=useState(''),[filter,F]=useState('')
 const dialog=useRef(null)
 const [story,read]=useState(null)
 const [limit,setLimit]=useState(PAGE_SIZE)
 useCatalogReturn(!p&&!wishlist&&!cartPage,limit,setLimit)
 const sentinel=useRef(null)
 const hasMore=items.length>limit
 useEffect(()=>{
   const node=sentinel.current
   if(!node||!window.IntersectionObserver)return
   const observer=new IntersectionObserver(([entry])=>{
     if(!entry.isIntersecting||document.activeElement?.closest('#storeFooter'))return
     observer.disconnect()
     setLimit(current=>current===limit?current+PAGE_SIZE:current)
   },{rootMargin:'0px 0px 280px 0px'})
   function start(){
     observer.observe(node)
   }
   if(window.scrollY>0||limit>PAGE_SIZE)start()
   else window.addEventListener('scroll',start,{passive:true,once:true})
   return ()=>{
     window.removeEventListener('scroll',start)
     observer.disconnect()
   }
 },[limit,items.length,p,wishlist,cartPage])
 function openStory(i){dialog.current.close();read(i)}
 const [listMode,setListMode]=useState(false)
 const [department,setDepartment]=useState('')
 const [budget,setBudget]=useState('')
 const [first,setFirst]=useState(null)
 const compareDialog=useRef(null)
 function compare(item){setFirst(item);compareDialog.current.showModal()}
 const [recent,setRecent]=useState([])
 useEffect(()=>{
   try{
     const ids=JSON.parse(sessionStorage.getItem('shopmix.recent')||'[]')
     const list=recentItems(items,[p?.id,...(Array.isArray(ids)?ids:[])])
     setRecent(list)
     sessionStorage.setItem('shopmix.recent',JSON.stringify(list.map(x=>x.id)))
   }catch{}
 },[items,p?.id])
 function clearRecent(){
   setRecent([])
   try{sessionStorage.removeItem('shopmix.recent')}catch{}
 }
 const [order,setOrder]=useState('all')
 const {ids,mode,heart,error}=useWishlist()
 function show(title){P(title);O(false);dialog.current.showModal()}
 function search(s,max=''){setBudget(max);s=s.trim();setDepartment('');setOrder('all');S(s);F(s||'All products');show('Search results')}
 const matches=s=>matching(items,s)
 const results=panel==='Search results'?matches(filter==='All products'?'':filter)
   .filter(x=>(!department||department===x.category)&&(!budget||under(x,budget))):[]
 if(order==='price'||order==='high')results.sort((a,b)=>a.currency===b.currency?(regularPrice(a)-regularPrice(b))*(order==='high'?-1:1):a.currency==='USD'?-1:1)
 if(order==='latest')results.sort((a,b)=>b.id-a.id)
 const saved=ids.map(id=>items.find(x=>x.id===id)).filter(Boolean)
 const basket=useCart(items,cartPage)
 const {count,add,busy}=basket
 function cards(title,list,id){
   return list.length>0&&<section id={id}>
     <div className="lineTitle"><h2>{title}</h2>{id==='featured'&&hasMore&&<a href="#storeFooter" onClick={()=>document.getElementById('storeFooter').focus({preventScroll:true})}>Skip to footer</a>}{id==='featured'&&<button onClick={()=>search('')}>View all <ArrowUpRight size={16}/></button>}</div>
     <div className="tiles">{list.map(x=><ProductTile key={x.id} item={x} compare={items.length>1?compare:null} {...{heart,add,busy}}/>)}</div>
   </section>
 }
 const entries=useMemo(()=>{
   const groups=new Map()
   for(const item of items)if(item.category&&!groups.has(item.category))groups.set(item.category,'/'+item.photo)
   return groups.size?[...groups]:departments
 },[items])
 const cats=items.length?entries.map(([name])=>name):[]
 function selectCategory([name,,storyId]){
   if(storyId!==undefined)return openStory(storyId)
   search('')
   setDepartment(name)
   dialog.current.scrollTop=0
 }
 const categories=cats.length?<div className="departments">{cats.map(c=>
   <button key={c} onClick={()=>{search("");setDepartment(c)}}>{photo(items.find(x=>x.category===c).photo,'','category')}<span>{c}<ArrowUpRight size={18}/></span></button>
 )}</div>:<PreviewDepartments onRead={openStory}/>
 const [sessionFallback,setSessionFallback]=useState(false)
 const signedIn=mode==='account'||(mode==='failed'&&sessionFallback)
 useEffect(()=>{
 const params=new URLSearchParams(location.search)
 if(params.get('open')==='Wishlist')location.replace('/wishlist')
 else if(params.get('open')==='Cart')location.replace('/cart')
 else if(/^[0-6]$/.test(params.get('story')||''))read(Number(params.get('story')))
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
 <input aria-label="Search products" type="search" placeholder="Search products and departments" value={query} onFocus={()=>O(true)} onClick={()=>O(true)} onChange={e=>{S(e.target.value);O(true)}}/>
 <button aria-label="Search"><Search/></button>
 {open&&<SearchPreview recent={recent} clearRecent={clearRecent} deals={()=>search('','25')} items={items} matches={matches(query)} term={query.trim()} browse={()=>{O(false);show('Categories')}}/>}</form>
 return <>
 <StoreHeader account={signedIn?'/profile':'/login'} search={searchForm} count={count} saved={saved.length}
   categories={<CategoryMenu entries={entries} items={items} select={selectCategory}/>} openCategories={()=>show('Categories')}/>
 <main className={'storeMain'+(!cartPage&&!wishlist&&!p?' front':'')}>
 {!p&&!wishlist&&!cartPage&&<ShoppingTools items={items}/>}
 {error&&<div className="wishError" role="alert">{error} <button onClick={()=>location.reload()}>Retry</button></div>}
 {!cartPage&&basket.error&&<div role="alert" className="wishError">{basket.error} <a href="/cart">View cart</a></div>}
 {cartPage?<ShoppingCart state={basket}/>:wishlist?<Favorites saved={saved} mode={mode} heart={heart} add={add} busy={busy}/>:p?<><div className="trail"><a href="/">Home</a> / {label.category}</div>
 <div className="overview">
 <div className="gallery" data-detail={focus>0} style={{"--focus":["center","center 20%","center","center 80%"][focus]}}><button aria-label="Enlarge product image" onClick={()=>show('Image')}>{photo(p.photo,p.name,'product')}<ZoomIn/></button>
   <div className="lens">{['Full view','Top','Center','Base'].map((mode,i)=><button key={mode} aria-pressed={focus===i} onClick={()=>setFocus(i)}>{mode}</button>)}</div>
 </div>
 <section className="productCopy">
   <div className="lineTitle"><span className="eyebrow">{label.category}</span>{heart(p)}</div>
   <h1>{label.headline}</h1>
   <Summary model={community}/>
   {label.subtitle&&<p className="specLine">{label.subtitle}</p>}
   {label.option&&<div className="optionLine">Selected option <b>{label.option}</b></div>}
   <div className="priceLine"><h2><ProductPrice item={p}/></h2>{typeof p.in_stock==='boolean'&&<small>{p.in_stock?'In stock':'Out of stock'}</small>}</div>
   <div className="buyPanel">
     <div className="lineTitle">Quantity
       <div className="stepper">
         <button aria-label="Decrease quantity" onClick={()=>Q(Math.max(1,qty-1))}><Minus/></button>
         {qty}
         <button aria-label="Increase quantity" onClick={()=>Q(Math.min(99,qty+1))}><Plus/></button>
       </div>
     </div>
     <button className="addBag" disabled={busy||p.currency!=='USD'||p.in_stock===false} onClick={()=>add(p,qty)}>
       {p.in_stock===false?'Out of stock':p.currency==='USD'?'Add to bag':'USD price pending'}<ArrowRight/>
     </button>
     <small>Checkout is paused. You can still save items.</small>
   </div>
   <div className="productHelp"><a href="/shipping"><Truck/> US delivery</a><a href="/refund"><RotateCcw/> Returns</a></div>
   {items.some(x=>x.id!==p.id)&&<button className="compareKey" onClick={()=>compare(p)}>Compare products</button>}
   <ShoppingTools items={items} product={p} {...{qty,add,busy}}/>
   {p.description&&<p className="smDescription">{p.description}</p>}
   <Specifications item={p} label={label} extra={community.data?.specs}/>
   <details><summary>Shipping &amp; delivery</summary>
     <p>Orders are paused while we verify US delivery routes. Standard shipping is included for eligible USD items. Timing depends on the warehouse, carrier and ZIP code.</p>
     <a href="/shipping">Delivery policy →</a>
   </details>
 </section></div>
 <Community model={community} product={p.id} signedIn={signedIn}/>
 {cards('You may also like',moreItems.slice(0,4),'related')}</>:<>
   <div className="homeGrid">
   <Campaign items={items} onRead={openStory}/>
   <section id="departments">
     <div className="lineTitle"><h2>Browse departments</h2>
       <button onClick={()=>show('Categories')}>View all <ArrowUpRight size={16}/></button>
     </div>
     {categories}
   </section>
   <NewYearPicks items={items}/>
   {items.length?<>
     {cards('The selection',items.slice(0,limit),'featured')}
     {hasMore&&<div className="catalogEnd">
       <span className="catalogTrigger" ref={sentinel} aria-hidden="true"/>
       <button type="button" onClick={()=>setLimit(limit+PAGE_SIZE)}>Show more</button>
     </div>}
   </>:null}
   {!items.length&&<section className="opening" id="featured">
     <div><h2>Our store is in preview</h2><p>New orders are paused. You can still review your order history.</p></div>
     <a href="/profile?orders=1">My orders <ArrowRight/></a>
   </section>}
   </div>
 </>}
 </main>
 <StoreFooter/>
 {story!==null&&<StoryDialog story={story} close={()=>read(null)}/>}
 <dialog className="storeDialog" aria-label="Compare products" ref={compareDialog} onClose={()=>setFirst(null)}>
   <div className="lineTitle"><h2>Compare products</h2><button className="round" aria-label="Close comparison" onClick={()=>compareDialog.current.close()}><X/></button></div>
   {first&&<Compare first={first} items={items}/>}
 </dialog>
 <dialog className="storeDialog" ref={dialog} onClose={()=>P('')}>
   <div className="lineTitle"><h2>{panel}</h2><button className="round" onClick={()=>dialog.current.close()} aria-label="Close"><X/></button></div>
   {panel==='Image'&&p&&<Image src={'/'+p.photo} alt={p.name} width={1200} height={1200}/>}
   {panel==='Categories'&&<CategoryList entries={entries} items={items} select={selectCategory} focus/>}
   {panel==='Search results'&&<>
     {(!department||filter!=='All products')&&<form className="searchAgain" onSubmit={e=>{e.preventDefault();search(query)}}>
       <input aria-label="Search again" type="search" value={query} onChange={e=>S(e.target.value)}/>
       <button><Search/>Search</button>
     </form>}
     {items.length>0&&<div className="filterBar">
       <SlidersHorizontal/>
       <select aria-label="Filter department" value={department} onChange={e=>setDepartment(e.target.value)}>
         <option value="">All departments</option>{cats.map(c=><option key={c}>{c}</option>)}
       </select>
       <select aria-label="Item budget" value={budget} onChange={e=>setBudget(e.target.value)}>
         <option value="">Any price</option>{[15,25,50,100].map(n=><option key={n} value={n}>Under ${n}</option>)}
       </select>
       <select aria-label="Sort products" value={order} onChange={e=>setOrder(e.target.value)}>
         <option value="all">Recommended</option><option value="latest">Latest</option><option value="price">Lowest price</option><option value="high">Highest price</option>
       </select>
       <button className="round" aria-label="Toggle list view" aria-pressed={listMode} onClick={()=>setListMode(v=>!v)}>{listMode?<LayoutGrid/>:<List/>}</button>
     </div>}
     {results.length?<div className={listMode?'asList':''}>{cards((department||filter)+' ('+results.length+')',results,'matches')}</div>:
       <section className="noResults"><h3>{items.length?'No products found':'Our store is in preview'}</h3>
         <p>{items.length?'Try a different keyword or department.':'Browse departments while the collection is being prepared.'}</p>
         {items.length>0&&<button onClick={()=>search('')}>Clear search &amp; filters</button>}
         {categories}
       </section>}
   </>}
 </dialog></>
}
