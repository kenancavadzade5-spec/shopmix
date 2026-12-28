import CheckoutHold from './hold'

// Always omit the checkout and payment forms, including after OAuth redirects.
export default function PurchaseLayout() {
  return <CheckoutHold/>
}
