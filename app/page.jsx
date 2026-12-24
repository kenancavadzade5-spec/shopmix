import {pageMetadata} from './seo.mjs'
import Shop from './shop'
import {catalog} from './catalog'
export const metadata=pageMetadata('/')
export default async function Home(){return <Shop items={await catalog()}/>}
