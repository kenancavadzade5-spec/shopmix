import {Feature,StoreHeader,StoreFooter} from './store-frame'

export default function NotFound(){
  return <><StoreHeader/><main className="storeMain">
    <Feature image="7a697fe64a1201c4" tag="404 / LOST & FOUND" title="Off the map.">
      <p>This page may have moved. Discover something new in the collection.</p>
      <a href="/" className="btn">Explore the store</a>
    </Feature>
    <StoreFooter/>
  </main></>
}
