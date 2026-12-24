import {productMetadata,productSchema} from '../../seo.mjs'
import Shop from '../../shop'
import {catalog} from '../../catalog'
import {notFound} from 'next/navigation'
async function get(params){
 const {slug}=await params
 const item=(await catalog()).find(p=>p.slug===slug)
 if(!item)notFound()
 return item
}
export async function generateMetadata({params}){
 const p=await get(params)
 return productMetadata(p)
}
export default async function Detail({params}){
 const p=await get(params)
 const schema=productSchema(p)
 return <><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(schema).replace(/</g,'\\u003c')}}/><Shop items={await catalog()} p={p}/></>
}
