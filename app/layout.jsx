export const dynamic='force-dynamic'
import './style.css'
import {origin} from './seo.mjs'
export const metadata={metadataBase:origin}
export default function Layout({children}){return <html lang="en"><body>{children}</body></html>}
