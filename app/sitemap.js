import {catalog} from './catalog'
import {sitemapEntries} from './seo.mjs'

export const dynamic='force-dynamic'
export default async function sitemap(){
  return sitemapEntries(await catalog())
}
