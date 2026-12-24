import {notFound} from 'next/navigation'
import {policies} from '../policies.mjs'
import {policyMetadata} from '../seo.mjs'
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
  return <main className={styles.page}>
    <div className={styles.top}><a className="logo" href="/">ShopMix.com</a><a href="/profile?orders=1">My orders →</a></div>
    <PolicyLinks />
    <div className={styles.paper}>
      <p className={styles.label}>SHOPMIX · US STORE</p>
      <h1>{title}</h1><p>{summary}</p>
      {sections.map(([heading,copy])=><section key={heading}><h2>{heading}</h2><p>{copy}</p></section>)}
      <section><h2>Contact ShopMix</h2>
        <p>Email <a href="mailto:orders@getshopmix.com">orders@getshopmix.com</a>. For an order question, include your order number. Please keep passwords and payment details private.</p>
      </section>
    </div>
    <a href="/">← Back to ShopMix</a>
  </main>
}
