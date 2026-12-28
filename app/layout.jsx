export const dynamic='force-dynamic'
import '@fontsource-variable/dm-sans'
import './style.css'
import './premium.css'
import {origin} from './seo.mjs'
export const metadata={metadataBase:origin}
export default function Layout({children}){return <html lang="en"><body>{children}</body></html>}
