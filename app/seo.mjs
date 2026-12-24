import {price} from './money.mjs'
import {policies} from './policies.mjs'

const brand='ShopMix.com'
const fallbackImage='/036613ce6d4bc58a.png'
export const origin=new URL(process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? 'https://'+process.env.VERCEL_PROJECT_PRODUCTION_URL
  : process.env.NODE_ENV==='development' ? 'http://localhost:'+(process.env.PORT || '3000') : 'https://getshopmix.com'))
const absolute=path=>new URL(path,origin).href

const pages={
  '/':['Everyday essentials','Discover ShopMix collections and learn about US delivery, order requests and returns.'],
  '/cart':['Shopping cart','Review your ShopMix cart, change quantities and apply a promo code before checkout.'],
  '/wishlist':['My wishlist','View your saved ShopMix products and move your favorites to the cart.'],
  '/login':['Sign in','Sign in to ShopMix with Google to manage your account, saved items and orders.'],
  '/profile':['My account','Manage your ShopMix profile, addresses, order history and delivery updates.'],
  '/checkout':['Checkout','Review your ShopMix cart and enter your contact and shipping information.'],
  '/payment':['Payment review','Review your delivery information and order total before submitting an unpaid ShopMix order request.'],
  '/admin':['Admin','Manage ShopMix products, discounts, orders and customer profiles.']
}

function metadata(path,title,description,image,alt,index) {
  const canonical=absolute(path)
  const fullTitle=path==='/' ? brand+' | '+title : title+' | '+brand
  return {
    title:{absolute:fullTitle},description,
    alternates:{canonical},
    robots:index && process.env.VERCEL_ENV!=='preview' ? {index:true,follow:true,'max-image-preview':'large'} : {index:false,follow:false},
    openGraph:{type:'website',locale:'en_US',siteName:brand,url:canonical,title:fullTitle,
      description,images:[{url:absolute(image),alt}]},
    twitter:{card:'summary_large_image',title:fullTitle,description,images:[absolute(image)]}
  }
}

export function pageMetadata(path) {
  const [title,description]=pages[path]
  return metadata(path,title,description,fallbackImage,'ShopMix product collection',path==='/')
}

export const productPath=p=>'/product/'+encodeURIComponent(p.slug)

export function policyMetadata(key) {
  const {title,summary}=policies[key]
  return metadata('/'+key,title,summary,fallbackImage,'ShopMix',true)
}

export function productMetadata(p) {
  const terms=p.minimum_cents ? ' on qualifying orders' : ''
  const amount=p.currency==='USD' ? price(p)+terms+' with free US shipping.' : price(p)+'. USD price pending.'
  const description='Explore '+p.name+' in '+p.category+' at ShopMix. '+amount
  return metadata(productPath(p),p.seo_title || p.name,p.seo_description || description,'/'+p.photo,p.name,true)
}

export function productSchema(p) {
  const meta=productMetadata(p)
  const url=meta.alternates.canonical
  const product={
    '@context':'https://schema.org','@type':'Product','@id':url+'#product',
    url,name:p.name,description:p.description || meta.description,category:p.category,
    image:[meta.openGraph.images[0].url],sku:String(p.id)
  }
  // A conditional sale is not an unconditional unit offer. Use the regular price instead.
  if (p.currency==='USD') {
    const cents=p.minimum_cents ? p.original_cents : p.cents
    if (Number.isSafeInteger(cents) && cents>=0) product.offers={
      '@type':'Offer',url,priceCurrency:'USD',price:(cents/100).toFixed(2),
      seller:{'@type':'Organization',name:brand,url:absolute('/')}
    }
  }
  return product
}

export function sitemapEntries(items) {
  return [{url:absolute('/')},...Object.keys(policies).map(key=>({url:absolute('/'+key)})),...items.filter(p=>p.published!==false).map(p=>({
    url:absolute(productPath(p)),images:[absolute('/'+p.photo)]
  }))]
}
