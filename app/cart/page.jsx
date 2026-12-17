import Shop from '../shop'
import {catalog} from '../catalog'

export const metadata = {title:'Shopping cart', robots:{index:false}}
export default async function CartPage() {
  return <Shop items={await catalog()} cartPage />
}
