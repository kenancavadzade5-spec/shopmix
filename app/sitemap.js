import {origin,catalog} from './catalog'
export const dynamic='force-dynamic'
export default async function sitemap(){return ['/',...(await catalog()).map(p=>'/product/'+p.slug)].map(path=>({url:new URL(path,origin).href}))}
