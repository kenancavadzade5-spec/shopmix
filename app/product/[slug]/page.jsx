import Shop from '../../shop'
import {catalog,origin} from '../../catalog'
import {notFound} from 'next/navigation'
async function get(params){
 const {slug}=await params
 const item=(await catalog()).find(p=>p.slug===slug)
 if(!item)notFound()
 return item
}
export async function generateMetadata({params}){
 const p=await get(params)
 return {title:p.name,description:p.name+' · '+p.category+' · '+(p.cents/100).toFixed(2)+' AZN at ShopMix.',alternates:{canonical:'/product/'+p.slug},openGraph:{title:p.name,images:['/'+p.photo]}}
}
export default async function Detail({params}){
 const p=await get(params)
 const schema={'@context':'https://schema.org','@type':'Product',name:p.name,image:new URL('/'+p.photo,origin).href,offers:{'@type':'Offer',priceCurrency:'AZN',price:(p.cents/100).toFixed(2),url:new URL('/product/'+p.slug,origin).href}}
 return <><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(schema).replace(/</g,'\\u003c')}}/><Shop items={await catalog()} p={p}/></>
}
