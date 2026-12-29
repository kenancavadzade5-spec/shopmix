import {pageMetadata} from '../seo.mjs'
import {cookies} from 'next/headers'
import {notFound, redirect} from 'next/navigation'
import {adminRPC} from './rpc.mjs'
import Admin from './panel'
import {readdir} from 'node:fs/promises'
import {join} from 'node:path'

export const metadata=pageMetadata('/admin')
export default async function AdminPage({searchParams}) {
  const jar = await cookies()
  const prefix = process.env.NODE_ENV === 'development' ? 'sm-' : '__Host-sm-'
  const token = jar.get(prefix + 'access')?.value
  const section=(await searchParams)?.section
  const next=['feedback','fulfillment'].includes(section)?section:'admin'
  const enter=next==='admin'?'/auth/admin?enter=1':'/auth/admin?enter=1&next='+next
  if (!token && !jar.has(prefix + 'refresh')) redirect('/login?next='+next)
  if (!token) redirect(enter)
  const response = await adminRPC(token, {op:'check'}).catch(()=>null)
  if (response?.status === 401) redirect(enter)
  if (response?.status === 403) notFound()
  const permissions = response?.ok ? await response.json().catch(()=>null) : null
  if (!permissions) return <main>Admin access could not be verified. Please try again later.</main>
  if (permissions?.allowed !== true) notFound()
  if (permissions.currency !== 'USD') return <main>Apply the USD pricing migration before managing products.</main>
  const files = await readdir(join(process.cwd(),'public'))
  const photos = files.filter(file=>/^[a-zA-Z0-9_-]{1,120}\.(png|jpg|jpeg|webp|avif)$/.test(file))
  const initialSection=section==='ai'?'ShopMix AI':next==='feedback'?'Feedback':next==='fulfillment'?'Fulfillment':'Dashboard'
  return <Admin key={initialSection} photos={photos} initialSection={initialSection}/>
}
