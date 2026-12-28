import Image from 'next/image'
import PolicyLinks from './policy-links'

function Icon({name}) {
  return <img className="storeIcon" src={'/'+name+'.svg'} alt="" width="22" height="22"/>
}

export function StoreHeader({account='/profile',count=0,saved=0,search,categories}) {
  const explore=categories || <a href="/?categories=1">Categories</a>
  return <>
    <aside className="deliveryStrip"><a href="/shipping">Complimentary US delivery　↗</a></aside>
    <header className="storeHead">
      <a className="logo" href="/">ShopMix</a>
      <nav><a href="/#featured">Shop</a>{explore}<a href="/shipping">Delivery</a></nav>
      <div className="storeSearch">
        <input type="checkbox" className="searchToggle" aria-label="Show search"/><Icon name="search"/>
        {search || <form action="/"><input name="q" type="search" aria-label="Search products" placeholder="Find your everyday essentials"/></form>}
      </div>
      <a className="accountLink" href={account} aria-label={account==='/login'?'Sign in':'My account'}><Icon name="user"/></a>
      <a href="/wishlist" aria-label={'Wishlist, '+saved+' items'}><Icon name="heart"/>{saved>0&&<sup>{saved}</sup>}</a>
      <a href="/cart" aria-label={'Cart, '+count+' items'}><Icon name="cart"/>{count>0&&<sup>{count}</sup>}</a>
    </header>
    <div className="storeTabs">
      <a href="/"><Icon name="orders"/>Home</a>
      <a href="/?categories=1"><Icon name="search"/>Explore</a>
      <a href="/cart"><Icon name="cart"/>Bag</a>
      <a href={account}><Icon name="user"/>Account</a>
    </div>
  </>
}

export function StoreFooter(){
  return <footer className="storeFoot" id="about">
    <a className="logo" href="/">ShopMix</a>
    <a href="/profile?orders=1">My orders</a>
    <PolicyLinks/>
  </footer>
}

export function Feature({image,tag,title,children}){
  return <section className="feature">
    <div>
      <b>{tag}</b><h1>{title}</h1>
      {children}
    </div>
    <Image src={'/'+image+'.png'} width={680} height={600} sizes="(max-width:820px) 96vw, 644px" alt="" preload/>
  </section>
}
