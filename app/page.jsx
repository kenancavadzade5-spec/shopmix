import Shop from './shop'
import {catalog} from './catalog'
export const metadata={alternates:{canonical:'/'}}
export default async function Home(){return <Shop items={await catalog()}/>}
