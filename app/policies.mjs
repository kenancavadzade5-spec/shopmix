export const policies = {
  shipping: {
    title: 'Shipping',
    summary: 'How US delivery works, when to expect an update and where to find tracking details.',
    sections: [
      ['Where we ship', 'ShopMix accepts requests for US addresses. Enter a complete street address, apartment number if needed, city, state and ZIP code. Availability depends on the product and destination.'],
      ['Delivery costs', 'Standard US shipping is included in the displayed USD price for eligible items. Review the order summary before submitting. Checkout currently records an unpaid request.'],
      ['Timing and delays', 'We check stock and available routes before confirming an order. Delivery estimates vary by warehouse, carrier and ZIP code. If we cannot meet a promised shipping date, we will offer a revised date and the option to cancel.'],
      ['Tracking a package', 'Sign in and open My orders. When a carrier and tracking number are available, they appear with the order. Separate packages may arrive on different days. Contact us promptly if the delivery address is wrong or a package is missing.']
    ]
  },
  refund: {
    title: 'Refunds & returns',
    summary: 'How to cancel an unpaid request, report a delivery problem or ask for a return.',
    sections: [
      ['Cancel a request', 'Email us as soon as possible with your order number. An unpaid request has no charge to refund. If the package has already shipped, ask for return instructions.'],
      ['Damaged, incorrect or missing items', 'Tell us which item was affected, what happened and when the package arrived. If possible, include photos of the item and packaging. Cover personal information on labels before sharing images.'],
      ['Before sending anything back', 'Keep the packaging and contact us first. We will explain the available options, return address, applicable time limits and who pays shipping. The address printed on a parcel may not accept returns.'],
      ['Refunds', 'If a payment was collected and a refund is due, we will confirm the amount and return it to the original payment method. Posting time depends on the payment provider. Never send card details by email. This policy does not limit your rights under applicable law.']
    ]
  },
  privacy: {
    title: 'Privacy policy',
    summary: 'What ShopMix collects, how we use it and how to manage your information.',
    sections: [
      ['Account and orders', 'Google sign-in provides an account identifier, name and email through Supabase. We use these to authenticate you. We store saved items, cart contents, preferences and any contact or delivery details you enter to manage your account and order requests.'],
      ['Cookies and browser storage', 'Session cookies keep you signed in. Guest favorites, cart items and checkout drafts may be stored in your browser. Sign out and clear site data on shared devices. Clearing browser data does not delete your account.'],
      ['Service providers', 'Vercel and Render host the storefront and related services. Supabase provides authentication and data storage. Resend processes transactional email. We use destination ZIP codes to check delivery options. Fulfillment partners and carriers may need shipping details to deliver an approved order.'],
      ['Retention and choices', 'We keep information while needed to operate your account, fulfill orders, resolve disputes and meet legal obligations. In My profile you can update details and preferences or request account deletion. A fresh Google sign-in may be required. Contact us about access, corrections or deletion.']
    ]
  },
  terms: {
    title: 'Terms of service',
    summary: 'The terms for using ShopMix, reviewing prices and submitting an order request.',
    sections: [
      ['Your account', 'Use your own Google account and provide accurate information. Keep your account secure and sign out on shared devices. Do not interfere with the store, access another person’s account or misuse discount codes.'],
      ['Prices and availability', 'Purchasable items are priced in US dollars. Review the variant, quantity, delivery address, discounts and total before submitting. Stock and routes can change. Adding an item to the cart does not reserve it.'],
      ['Order requests', 'Submitting checkout sends an unpaid request for review. It does not charge a card or guarantee fulfillment. We may contact you to confirm availability, correct an error or explain why a request cannot be fulfilled.'],
      ['Updates and support', 'We use the email address associated with your account for order updates. Review Shipping and Refunds & returns for delivery problems and cancellations. Applicable consumer rights remain in effect.']
    ]
  }
}
