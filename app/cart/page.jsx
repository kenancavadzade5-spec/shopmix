import {pageMetadata} from '../seo.mjs'
import Shop from '../shop'
import {catalog} from '../catalog'

export const metadata=pageMetadata('/cart')
export default async function CartPage() {
  return <Shop items={await catalog()} cartPage />
}
