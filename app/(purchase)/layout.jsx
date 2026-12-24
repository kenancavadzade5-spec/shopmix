import PolicyLinks from '../policy-links'

// Keep both steps closed, including direct navigation and OAuth resumes.
export default function CheckoutHold() {
  return <main>
    <a className="logo" href="/">ShopMix.com</a>
    <section className="emptyCatalog">
      <h1>Checkout is paused</h1>
      <p>We are not accepting orders or payments. No order has been placed and no payment has been taken.</p>
      <a className="btn" href="/cart">Back to cart</a>
      <a href="/">Back to ShopMix</a>
    </section>
    <PolicyLinks />
  </main>
}
