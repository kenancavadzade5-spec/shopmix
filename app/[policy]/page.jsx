import {notFound} from 'next/navigation'
import {policies} from '../policies.mjs'
import {policyMetadata} from '../seo.mjs'
import {StoreHeader,StoreFooter} from '../store-frame'
import PolicyLinks from '../policy-links'
import styles from './policy.module.css'

async function resolvePolicy(params) {
  const {policy}=await params
  if (!Object.hasOwn(policies,policy)) notFound()
  return policy
}

export async function generateMetadata({params}) {
  return policyMetadata(await resolvePolicy(params))
}

export default async function PolicyPage({params}) {
  const key=await resolvePolicy(params)
  const {title,summary,sections}=policies[key]
  return <><StoreHeader/><main className={styles.page}>
    <div className={styles.side}><span className="eyebrow">Customer care</span><PolicyLinks/></div>
    <div className={styles.paper}>
      <h1>{title}</h1><p>{summary}</p>
      {sections.map(([heading,copy])=><details key={heading} open={heading===sections[0][0]}><summary>{heading}</summary><p>{copy}</p></details>)}
      <section><h2>Contact ShopMix</h2>
        <p>Email <a href="mailto:orders@getshopmix.com">orders@getshopmix.com</a>. For an order question, include your order number. Please keep passwords and payment details private.</p>
      </section>
    </div>
    <a className="btn" href="/profile?orders=1">My orders →</a>
  </main><StoreFooter/></>
}
