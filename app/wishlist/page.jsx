import {pageMetadata} from '../seo.mjs'
import Shop from '../shop'
import { catalog } from '../catalog'

export const metadata=pageMetadata('/wishlist')
export default async function WishlistPage() {
  return <Shop items={await catalog()} wishlist />
}
