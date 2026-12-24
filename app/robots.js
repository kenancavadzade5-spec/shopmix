import {origin} from './seo.mjs'

export const dynamic='force-dynamic'
export default function robots(){
  // Keep private pages crawlable so their noindex response can be read.
  return {rules:{userAgent:'*',allow:'/',disallow:'/auth/'},sitemap:new URL('/sitemap.xml',origin).href}
}
