import Shop from '../shop'
import { catalog } from '../catalog'

export const metadata = { title: 'My wishlist', robots: { index: false } }

export default async function WishlistPage() {
  return <Shop items={await catalog()} wishlist />
}
